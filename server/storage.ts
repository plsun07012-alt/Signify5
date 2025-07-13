import { translations, type Translation, type InsertTranslation } from "@shared/schema";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getTranslation(id: number): Promise<Translation | undefined>;
  createTranslation(translation: InsertTranslation): Promise<Translation>;
  getRecentTranslations(limit?: number): Promise<Translation[]>;
}

export class MemStorage implements IStorage {
  private translations: Map<number, Translation>;
  currentId: number;

  constructor() {
    this.translations = new Map();
    this.currentId = 1;
  }

  async getTranslation(id: number): Promise<Translation | undefined> {
    return this.translations.get(id);
  }

  async createTranslation(insertTranslation: InsertTranslation): Promise<Translation> {
    const id = this.currentId++;
    const translation: Translation = { 
      ...insertTranslation, 
      id,
      createdAt: new Date(),
      confidence: insertTranslation.confidence || null
    };
    this.translations.set(id, translation);
    return translation;
  }

  async getRecentTranslations(limit: number = 20): Promise<Translation[]> {
    return Array.from(this.translations.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}

export const storage = new MemStorage();
