import { type MedicalReport, type InsertMedicalReport } from "../shared/schema.js";
import { randomUUID } from "crypto";

export interface IStorage {
  // Medical report methods
  createMedicalReport(report: InsertMedicalReport): Promise<MedicalReport>;
  getMedicalReport(id: string): Promise<MedicalReport | undefined>;
  updateMedicalReport(id: string, updates: Partial<InsertMedicalReport>): Promise<MedicalReport | undefined>;
  deleteMedicalReport(id: string): Promise<boolean>;
  listMedicalReports(): Promise<MedicalReport[]>;
}

export class MemStorage implements IStorage {
  private medicalReports: Map<string, MedicalReport>;

  constructor() {
    this.medicalReports = new Map();
  }

  async createMedicalReport(reportData: InsertMedicalReport): Promise<MedicalReport> {
    const id = randomUUID();
    const report: MedicalReport = {
      id,
      originalText: reportData.originalText || null,
      ocrConfidence: reportData.ocrConfidence || null,
      rawTests: reportData.rawTests || null,
      normalizedTests: reportData.normalizedTests || null,
      summary: reportData.summary || null,
      explanations: reportData.explanations || null,
      status: reportData.status || "processing",
      processingError: reportData.processingError || null,
      createdAt: new Date(),
    };
    this.medicalReports.set(id, report);
    return report;
  }

  async getMedicalReport(id: string): Promise<MedicalReport | undefined> {
    return this.medicalReports.get(id);
  }

  async updateMedicalReport(id: string, updates: Partial<InsertMedicalReport>): Promise<MedicalReport | undefined> {
    const existingReport = this.medicalReports.get(id);
    if (!existingReport) return undefined;

    const updatedReport: MedicalReport = {
      ...existingReport,
      ...updates,
    };
    this.medicalReports.set(id, updatedReport);
    return updatedReport;
  }

  async deleteMedicalReport(id: string): Promise<boolean> {
    return this.medicalReports.delete(id);
  }

  async listMedicalReports(): Promise<MedicalReport[]> {
    return Array.from(this.medicalReports.values());
  }
}

export const storage = new MemStorage();
