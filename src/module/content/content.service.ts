/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import { banners, healthTips, blogs, contentCategories } from "@db/schema/content.ts";
import { eq, and, desc, ilike, or, sql } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import type {
  Banner,
  NewBanner,
  HealthTip,
  NewHealthTip,
  Blog,
  NewBlog,
  ContentCategory,
  NewContentCategory,
} from "@db/schema/content.ts";

function toBanner(row: Banner) {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    imageUrl: row.imageUrl,
    linkUrl: row.linkUrl,
    linkText: row.linkText,
    position: row.position,
    targetAudience: row.targetAudience,
    startDate: row.startDate?.toISOString() ?? null,
    endDate: row.endDate?.toISOString() ?? null,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toHealthTip(row: HealthTip) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    category: row.category,
    tags: row.tags,
    imageUrl: row.imageUrl,
    authorId: row.authorId,
    isPublished: row.isPublished,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    viewCount: row.viewCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toBlog(row: Blog) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content: row.content,
    category: row.category,
    tags: row.tags,
    featuredImageUrl: row.featuredImageUrl,
    authorId: row.authorId,
    isPublished: row.isPublished,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    viewCount: row.viewCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCategory(row: ContentCategory) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    color: row.color,
    contentType: row.contentType,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export class ContentService {
  // Banners
  @Transactional()
  static async createBanner(
    data: Omit<NewBanner, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toBanner>>> {
    try {
      const [row] = await db.insert(banners).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create banner")];
      return [toBanner(row), null];
    } catch (e) {
      return [null, asError(e, "createBanner")];
    }
  }

  static async getBanner(id: string): Promise<Result<ReturnType<typeof toBanner> | null>> {
    try {
      const [row] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
      return [row ? toBanner(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getBanner")];
    }
  }

  static async listBanners(
    position?: string,
    targetAudience?: string,
    activeOnly = true,
  ): Promise<Result<ReturnType<typeof toBanner>[]>> {
    try {
      const conditions = [];
      if (position) conditions.push(eq(banners.position, position));
      if (targetAudience) conditions.push(eq(banners.targetAudience, targetAudience));
      if (activeOnly) {
        const now = new Date();
        conditions.push(
          and(
            eq(banners.isActive, true),
            or(
              sql`${banners.startDate} IS NULL`,
              sql`${banners.startDate} <= ${now}`,
            ),
            or(
              sql`${banners.endDate} IS NULL`,
              sql`${banners.endDate} >= ${now}`,
            ),
          ),
        );
      }

      const rows = await db
        .select()
        .from(banners)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(banners.sortOrder, desc(banners.createdAt));
      return [rows.map(toBanner), null];
    } catch (e) {
      return [null, asError(e, "listBanners")];
    }
  }

  @Transactional()
  static async updateBanner(
    id: string,
    data: Partial<NewBanner>,
  ): Promise<Result<ReturnType<typeof toBanner>>> {
    try {
      const [row] = await db
        .update(banners)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(banners.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Banner not found")];
      return [toBanner(row), null];
    } catch (e) {
      return [null, asError(e, "updateBanner")];
    }
  }

  @Transactional()
  static async deleteBanner(id: string): Promise<Result<void>> {
    try {
      await db.delete(banners).where(eq(banners.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteBanner")];
    }
  }

  // Health Tips
  @Transactional()
  static async createHealthTip(
    data: Omit<NewHealthTip, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toHealthTip>>> {
    try {
      const [row] = await db.insert(healthTips).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create health tip")];
      return [toHealthTip(row), null];
    } catch (e) {
      return [null, asError(e, "createHealthTip")];
    }
  }

  static async getHealthTip(id: string): Promise<Result<ReturnType<typeof toHealthTip> | null>> {
    try {
      const [row] = await db.select().from(healthTips).where(eq(healthTips.id, id)).limit(1);
      return [row ? toHealthTip(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getHealthTip")];
    }
  }

  static async getHealthTipBySlug(slug: string): Promise<Result<ReturnType<typeof toHealthTip> | null>> {
    // Health tips don't have slugs, but we could add one
    return this.getHealthTip(slug);
  }

  static async listHealthTips(
    category?: string,
    publishedOnly = true,
    limit = 20,
    offset = 0,
  ): Promise<Result<{ total: number; items: ReturnType<typeof toHealthTip>[] }>> {
    try {
      const conditions = [];
      if (category) conditions.push(eq(healthTips.category, category));
      if (publishedOnly) {
        conditions.push(
          and(eq(healthTips.isPublished, true), sql`${healthTips.publishedAt} <= NOW()`),
        );
      }

      const [items, countResult] = await Promise.all([
        db
          .select()
          .from(healthTips)
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(healthTips.publishedAt), desc(healthTips.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(healthTips)
          .where(conditions.length > 0 ? and(...conditions) : undefined),
      ]);

      return [{ total: countResult[0]?.count ?? 0, items: items.map(toHealthTip) }, null];
    } catch (e) {
      return [null, asError(e, "listHealthTips")];
    }
  }

  static async searchHealthTips(
    query: string,
    limit = 20,
  ): Promise<Result<ReturnType<typeof toHealthTip>[]>> {
    try {
      const rows = await db
        .select()
        .from(healthTips)
        .where(
          and(
            eq(healthTips.isPublished, true),
            sql`${healthTips.publishedAt} <= NOW()`,
            or(ilike(healthTips.title, `%${query}%`), ilike(healthTips.content, `%${query}%`)),
          ),
        )
        .orderBy(desc(healthTips.publishedAt))
        .limit(limit);
      return [rows.map(toHealthTip), null];
    } catch (e) {
      return [null, asError(e, "searchHealthTips")];
    }
  }

  @Transactional()
  static async updateHealthTip(
    id: string,
    data: Partial<NewHealthTip>,
  ): Promise<Result<ReturnType<typeof toHealthTip>>> {
    try {
      const updateData = { ...data, updatedAt: new Date() };
      if (data.isPublished === true) {
        updateData.publishedAt = new Date();
      }
      const [row] = await db
        .update(healthTips)
        .set(updateData)
        .where(eq(healthTips.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Health tip not found")];
      return [toHealthTip(row), null];
    } catch (e) {
      return [null, asError(e, "updateHealthTip")];
    }
  }

  @Transactional()
  static async deleteHealthTip(id: string): Promise<Result<void>> {
    try {
      await db.delete(healthTips).where(eq(healthTips.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteHealthTip")];
    }
  }

  static async incrementHealthTipView(id: string): Promise<Result<void>> {
    try {
      await db
        .update(healthTips)
        .set({ viewCount: sql`${healthTips.viewCount} + 1` })
        .where(eq(healthTips.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "incrementHealthTipView")];
    }
  }

  // Blogs
  @Transactional()
  static async createBlog(
    data: Omit<NewBlog, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toBlog>>> {
    try {
      const slug = data.slug || generateSlug(data.title);
      // Check for duplicate slug
      const [existing] = await db.select().from(blogs).where(eq(blogs.slug, slug)).limit(1);
      const finalSlug = existing ? `${slug}-${Date.now()}` : slug;

      const [row] = await db.insert(blogs).values({ ...data, slug: finalSlug }).returning();
      if (!row) return [null, APIError.internalServer("Failed to create blog")];
      return [toBlog(row), null];
    } catch (e) {
      return [null, asError(e, "createBlog")];
    }
  }

  static async getBlog(id: string): Promise<Result<ReturnType<typeof toBlog> | null>> {
    try {
      const [row] = await db.select().from(blogs).where(eq(blogs.id, id)).limit(1);
      return [row ? toBlog(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getBlog")];
    }
  }

  static async getBlogBySlug(slug: string): Promise<Result<ReturnType<typeof toBlog> | null>> {
    try {
      const [row] = await db.select().from(blogs).where(eq(blogs.slug, slug)).limit(1);
      return [row ? toBlog(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getBlogBySlug")];
    }
  }

  static async listBlogs(
    category?: string,
    publishedOnly = true,
    limit = 20,
    offset = 0,
  ): Promise<Result<{ total: number; items: ReturnType<typeof toBlog>[] }>> {
    try {
      const conditions = [];
      if (category) conditions.push(eq(blogs.category, category));
      if (publishedOnly) {
        conditions.push(
          and(eq(blogs.isPublished, true), sql`${blogs.publishedAt} <= NOW()`),
        );
      }

      const [items, countResult] = await Promise.all([
        db
          .select()
          .from(blogs)
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(blogs.publishedAt), desc(blogs.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(blogs)
          .where(conditions.length > 0 ? and(...conditions) : undefined),
      ]);

      return [{ total: countResult[0]?.count ?? 0, items: items.map(toBlog) }, null];
    } catch (e) {
      return [null, asError(e, "listBlogs")];
    }
  }

  static async searchBlogs(
    query: string,
    limit = 20,
  ): Promise<Result<ReturnType<typeof toBlog>[]>> {
    try {
      const rows = await db
        .select()
        .from(blogs)
        .where(
          and(
            eq(blogs.isPublished, true),
            sql`${blogs.publishedAt} <= NOW()`,
            or(ilike(blogs.title, `%${query}%`), ilike(blogs.content, `%${query}%`)),
          ),
        )
        .orderBy(desc(blogs.publishedAt))
        .limit(limit);
      return [rows.map(toBlog), null];
    } catch (e) {
      return [null, asError(e, "searchBlogs")];
    }
  }

  @Transactional()
  static async updateBlog(
    id: string,
    data: Partial<NewBlog>,
  ): Promise<Result<ReturnType<typeof toBlog>>> {
    try {
      const updateData = { ...data, updatedAt: new Date() };
      if (data.isPublished === true) {
        updateData.publishedAt = new Date();
      }
      if (data.title && !data.slug) {
        updateData.slug = generateSlug(data.title);
      }
      const [row] = await db
        .update(blogs)
        .set(updateData)
        .where(eq(blogs.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Blog not found")];
      return [toBlog(row), null];
    } catch (e) {
      return [null, asError(e, "updateBlog")];
    }
  }

  @Transactional()
  static async deleteBlog(id: string): Promise<Result<void>> {
    try {
      await db.delete(blogs).where(eq(blogs.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteBlog")];
    }
  }

  static async incrementBlogView(id: string): Promise<Result<void>> {
    try {
      await db
        .update(blogs)
        .set({ viewCount: sql`${blogs.viewCount} + 1` })
        .where(eq(blogs.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "incrementBlogView")];
    }
  }

  // Content Categories
  @Transactional()
  static async createCategory(
    data: Omit<NewContentCategory, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toCategory>>> {
    try {
      const [row] = await db.insert(contentCategories).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create category")];
      return [toCategory(row), null];
    } catch (e) {
      return [null, asError(e, "createCategory")];
    }
  }

  static async listCategories(
    contentType?: "health_tip" | "blog",
    activeOnly = true,
  ): Promise<Result<ReturnType<typeof toCategory>[]>> {
    try {
      const conditions = [];
      if (contentType) conditions.push(eq(contentCategories.contentType, contentType));
      if (activeOnly) conditions.push(eq(contentCategories.isActive, true));

      const rows = await db
        .select()
        .from(contentCategories)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(contentCategories.sortOrder, contentCategories.name);
      return [rows.map(toCategory), null];
    } catch (e) {
      return [null, asError(e, "listCategories")];
    }
  }

  @Transactional()
  static async updateCategory(
    id: string,
    data: Partial<NewContentCategory>,
  ): Promise<Result<ReturnType<typeof toCategory>>> {
    try {
      const [row] = await db
        .update(contentCategories)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(contentCategories.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Category not found")];
      return [toCategory(row), null];
    } catch (e) {
      return [null, asError(e, "updateCategory")];
    }
  }

  @Transactional()
  static async deleteCategory(id: string): Promise<Result<void>> {
    try {
      await db.delete(contentCategories).where(eq(contentCategories.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteCategory")];
    }
  }
}