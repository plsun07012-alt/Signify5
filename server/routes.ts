import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTranslationSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Translation API routes
  
  // GET /api/translations - Get recent translations
  app.get("/api/translations", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 20;
      const translations = await storage.getRecentTranslations(limit);
      res.json(translations);
    } catch (error) {
      console.error("Error fetching translations:", error);
      res.status(500).json({ error: "Failed to fetch translations" });
    }
  });

  // POST /api/translations - Create new translation
  app.post("/api/translations", async (req, res) => {
    try {
      const validatedData = insertTranslationSchema.parse(req.body);
      const translation = await storage.createTranslation(validatedData);
      res.status(201).json(translation);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid translation data", details: error.errors });
      } else {
        console.error("Error creating translation:", error);
        res.status(500).json({ error: "Failed to create translation" });
      }
    }
  });

  // GET /api/translations/:id - Get specific translation
  app.get("/api/translations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid translation ID" });
      }
      
      const translation = await storage.getTranslation(id);
      if (!translation) {
        return res.status(404).json({ error: "Translation not found" });
      }
      
      res.json(translation);
    } catch (error) {
      console.error("Error fetching translation:", error);
      res.status(500).json({ error: "Failed to fetch translation" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
