/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as ContentController from "@module/content/content.controller.ts";
import {
  createBannerSchema,
  updateBannerSchema,
  createHealthTipSchema,
  updateHealthTipSchema,
  createBlogSchema,
  updateBlogSchema,
  createCategorySchema,
  updateCategorySchema,
  listQuerySchema,
  searchQuerySchema,
  bannerQuerySchema,
} from "@module/content/content.controller.ts";

const router = Router();

// Public routes (no auth required for reading published content)
router.get(
  "/banners",
  validate(bannerQuerySchema, "query"),
  ContentController.listBanners,
);

router.get(
  "/health-tips",
  validate(listQuerySchema, "query"),
  ContentController.listHealthTips,
);

router.get(
  "/health-tips/search",
  validate(searchQuerySchema, "query"),
  ContentController.searchHealthTips,
);

router.get(
  "/health-tips/:id",
  ContentController.getHealthTip,
);

router.get(
  "/blogs",
  validate(listQuerySchema, "query"),
  ContentController.listBlogs,
);

router.get(
  "/blogs/search",
  validate(searchQuerySchema, "query"),
  ContentController.searchBlogs,
);

router.get(
  "/blogs/:id",
  ContentController.getBlog,
);

router.get(
  "/blogs/slug/:slug",
  ContentController.getBlogBySlug,
);

router.get(
  "/categories",
  ContentController.listCategories,
);

// Protected routes (require authentication)
router.use(authenticate);

// Banner management
router.post(
  "/banners",
  roleGuard("admin", "clinic_manager"),
  validate(createBannerSchema, "body"),
  ContentController.createBanner,
);

router.get(
  "/banners/:id",
  roleGuard("admin", "clinic_manager"),
  ContentController.getBanner,
);

router.patch(
  "/banners/:id",
  roleGuard("admin", "clinic_manager"),
  validate(updateBannerSchema, "body"),
  ContentController.updateBanner,
);

router.delete(
  "/banners/:id",
  roleGuard("admin", "clinic_manager"),
  ContentController.deleteBanner,
);

// Health Tip management
router.post(
  "/health-tips",
  roleGuard("admin", "clinic_manager", "doctor"),
  validate(createHealthTipSchema, "body"),
  ContentController.createHealthTip,
);

router.patch(
  "/health-tips/:id",
  roleGuard("admin", "clinic_manager", "doctor"),
  validate(updateHealthTipSchema, "body"),
  ContentController.updateHealthTip,
);

router.delete(
  "/health-tips/:id",
  roleGuard("admin", "clinic_manager"),
  ContentController.deleteHealthTip,
);

router.post(
  "/health-tips/:id/view",
  ContentController.incrementHealthTipView,
);

// Blog management
router.post(
  "/blogs",
  roleGuard("admin", "clinic_manager", "doctor"),
  validate(createBlogSchema, "body"),
  ContentController.createBlog,
);

router.patch(
  "/blogs/:id",
  roleGuard("admin", "clinic_manager", "doctor"),
  validate(updateBlogSchema, "body"),
  ContentController.updateBlog,
);

router.delete(
  "/blogs/:id",
  roleGuard("admin", "clinic_manager"),
  ContentController.deleteBlog,
);

router.post(
  "/blogs/:id/view",
  ContentController.incrementBlogView,
);

// Category management
router.post(
  "/categories",
  roleGuard("admin", "clinic_manager"),
  validate(createCategorySchema, "body"),
  ContentController.createCategory,
);

router.patch(
  "/categories/:id",
  roleGuard("admin", "clinic_manager"),
  validate(updateCategorySchema, "body"),
  ContentController.updateCategory,
);

router.delete(
  "/categories/:id",
  roleGuard("admin", "clinic_manager"),
  ContentController.deleteCategory,
);

export default router;