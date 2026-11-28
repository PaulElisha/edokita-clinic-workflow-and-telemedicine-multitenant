/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { ContentService } from "@module/content/content.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";

export const createBannerSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  imageUrl: z.string().url(),
  linkUrl: z.string().url().optional(),
  linkText: z.string().optional(),
  position: z.enum(["home_top", "home_middle", "clinic_page", "appointment_page", "sidebar"]).default("home_top"),
  targetAudience: z.enum(["all", "patients", "doctors", "staff"]).default("all"),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateBannerSchema = createBannerSchema.partial();

export const createHealthTipSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  imageUrl: z.string().url().optional(),
  authorId: z.string().uuid().optional(),
  isPublished: z.boolean().default(false),
});

export const updateHealthTipSchema = createHealthTipSchema.partial();

export const createBlogSchema = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  excerpt: z.string().optional(),
  content: z.string().min(1),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  featuredImageUrl: z.string().url().optional(),
  authorId: z.string().uuid().optional(),
  isPublished: z.boolean().default(false),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
});

export const updateBlogSchema = createBlogSchema.partial();

export const createCategorySchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  contentType: z.enum(["health_tip", "blog"]),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateCategorySchema = createCategorySchema.partial();

export const listQuerySchema = z.object({
  category: z.string().optional(),
  publishedOnly: z.enum(["true", "false"]).default("true"),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const searchQuerySchema = z.object({
  q: z.string().min(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const bannerQuerySchema = z.object({
  position: z.string().optional(),
  targetAudience: z.string().optional(),
  activeOnly: z.enum(["true", "false"]).default("true"),
});

export const createBanner = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createBannerSchema>>, res: Response) => {
    const data = {
      ...req.body,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    };
    const [banner, err] = await ContentService.createBanner(data);
    if (err) throw err;
    res.status(201).json({ success: true, data: banner });
  },
);

export const getBanner = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [banner, err] = await ContentService.getBanner(req.params.id);
    if (err) throw err;
    if (!banner) throw APIError.notFound("Banner not found");
    res.json({ success: true, data: banner });
  },
);

export const listBanners = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof bannerQuerySchema>>, res: Response) => {
    const { position, targetAudience, activeOnly } = req.query;
    const [banners, err] = await ContentService.listBanners(position, targetAudience, activeOnly !== "false");
    if (err) throw err;
    res.json({ success: true, data: banners });
  },
);

export const updateBanner = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateBannerSchema>>, res: Response) => {
    const data = {
      ...req.body,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    };
    const [banner, err] = await ContentService.updateBanner(req.params.id, data);
    if (err) throw err;
    res.json({ success: true, data: banner });
  },
);

export const deleteBanner = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.deleteBanner(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const createHealthTip = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createHealthTipSchema>>, res: Response) => {
    const [tip, err] = await ContentService.createHealthTip(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: tip });
  },
);

export const getHealthTip = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [tip, err] = await ContentService.getHealthTip(req.params.id);
    if (err) throw err;
    if (!tip) throw APIError.notFound("Health tip not found");
    res.json({ success: true, data: tip });
  },
);

export const listHealthTips = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof listQuerySchema>>, res: Response) => {
    const { category, publishedOnly, limit, offset } = req.query;
    const [result, err] = await ContentService.listHealthTips(category, publishedOnly !== "false", limit, offset);
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const searchHealthTips = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof searchQuerySchema>>, res: Response) => {
    const { q, limit } = req.query;
    const [tips, err] = await ContentService.searchHealthTips(q, limit);
    if (err) throw err;
    res.json({ success: true, data: tips });
  },
);

export const updateHealthTip = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateHealthTipSchema>>, res: Response) => {
    const [tip, err] = await ContentService.updateHealthTip(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: tip });
  },
);

export const deleteHealthTip = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.deleteHealthTip(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const incrementHealthTipView = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.incrementHealthTipView(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const createBlog = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createBlogSchema>>, res: Response) => {
    const [blog, err] = await ContentService.createBlog(req.body as any);
    if (err) throw err;
    res.status(201).json({ success: true, data: blog });
  },
);

export const getBlog = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [blog, err] = await ContentService.getBlog(req.params.id);
    if (err) throw err;
    if (!blog) throw APIError.notFound("Blog not found");
    res.json({ success: true, data: blog });
  },
);

export const getBlogBySlug = asyncHandler(
  async (req: MedplumRequest<{ slug: string }>, res: Response) => {
    const [blog, err] = await ContentService.getBlogBySlug(req.params.slug);
    if (err) throw err;
    if (!blog) throw APIError.notFound("Blog not found");
    // Increment view count
    await ContentService.incrementBlogView(blog.id);
    res.json({ success: true, data: blog });
  },
);

export const listBlogs = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof listQuerySchema>>, res: Response) => {
    const { category, publishedOnly, limit, offset } = req.query;
    const [result, err] = await ContentService.listBlogs(category, publishedOnly !== "false", limit, offset);
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const searchBlogs = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof searchQuerySchema>>, res: Response) => {
    const { q, limit } = req.query;
    const [blogs, err] = await ContentService.searchBlogs(q, limit);
    if (err) throw err;
    res.json({ success: true, data: blogs });
  },
);

export const updateBlog = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateBlogSchema>>, res: Response) => {
    const [blog, err] = await ContentService.updateBlog(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: blog });
  },
);

export const deleteBlog = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.deleteBlog(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const incrementBlogView = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.incrementBlogView(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const createCategory = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createCategorySchema>>, res: Response) => {
    const [category, err] = await ContentService.createCategory(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: category });
  },
);

export const listCategories = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, { contentType?: string; activeOnly?: string }>, res: Response) => {
    const { contentType, activeOnly } = req.query;
    const [categories, err] = await ContentService.listCategories(
      contentType as "health_tip" | "blog" | undefined,
      activeOnly !== "false",
    );
    if (err) throw err;
    res.json({ success: true, data: categories });
  },
);

export const updateCategory = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateCategorySchema>>, res: Response) => {
    const [category, err] = await ContentService.updateCategory(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: category });
  },
);

export const deleteCategory = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await ContentService.deleteCategory(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export default {
  createBanner,
  getBanner,
  listBanners,
  updateBanner,
  deleteBanner,
  createHealthTip,
  getHealthTip,
  listHealthTips,
  searchHealthTips,
  updateHealthTip,
  deleteHealthTip,
  incrementHealthTipView,
  createBlog,
  getBlog,
  getBlogBySlug,
  listBlogs,
  searchBlogs,
  updateBlog,
  deleteBlog,
  incrementBlogView,
  createCategory,
  listCategories,
  updateCategory,
  deleteCategory,
};