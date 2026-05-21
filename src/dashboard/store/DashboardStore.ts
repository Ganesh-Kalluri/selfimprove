/**
 * DashboardStore.ts — Centralized Reactive State Store
 */

import { Question, AnalyticsPayload, Settings, QuestionFilters } from "../../common/types";
import { sendBg } from "../../common/sendBg";

export interface DashboardState {
  allQuestions: Question[];
  filteredQuestions: Question[];
  activeTagFilter: string;
  searchQuery: string;
  currentPage: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
  analytics: AnalyticsPayload | null;
  intelligence: any | null;
  healthReport: any | null;
  settings: Settings | null;
  sessionTime: string;
  todayFocusTime: number;
}

type Listener = (state: DashboardState) => void;

class DashboardStore {
  private state: DashboardState = {
    allQuestions: [],
    filteredQuestions: [],
    activeTagFilter: "",
    searchQuery: "",
    currentPage: 0,
    pageSize: 25,
    totalPages: 1,
    totalItems: 0,
    analytics: null,
    intelligence: null,
    healthReport: null,
    settings: null,
    sessionTime: "Session: 00:00:00",
    todayFocusTime: 0,
  };

  private listeners = new Set<Listener>();

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  public getState(): DashboardState {
    return this.state;
  }

  public async loadAll(): Promise<void> {
    await Promise.all([
      this.loadSettings(),
      this.loadAnalytics(),
      this.loadIntelligence(),
      this.loadHealthReport(),
      this.loadQuestions()
    ]);
  }

  public async loadQuestions(): Promise<void> {
    const filters = this.buildFilters();
    const res = await sendBg("GET_QUESTIONS_PAGINATED", {
      page: this.state.currentPage,
      pageSize: this.state.pageSize,
      filters
    });

    if (res?.success && res.result) {
      this.state.filteredQuestions = res.result.items;
      this.state.currentPage = res.result.page;
      this.state.totalPages = res.result.totalPages;
      this.state.totalItems = res.result.total;
    } else {
      this.state.filteredQuestions = [];
      this.state.currentPage = 0;
      this.state.totalPages = 1;
      this.state.totalItems = 0;
    }

    const allRes = await sendBg("GET_QUESTIONS", {});
    this.state.allQuestions = allRes?.questions || [];

    this.emit();
  }

  public async loadAnalytics(): Promise<void> {
    const res = await sendBg("GET_ANALYTICS");
    if (res?.success && res.data) {
      this.state.analytics = res.data;
    }
    this.emit();
  }

  public async loadIntelligence(): Promise<void> {
    const res = await sendBg("GET_INTELLIGENCE");
    if (res?.success && res.data) {
      this.state.intelligence = res.data;
    }
    this.emit();
  }

  public async loadHealthReport(): Promise<void> {
    const res = await sendBg("GET_HEALTH_REPORT");
    if (res?.success && res.report) {
      this.state.healthReport = res.report;
    }
    this.emit();
  }

  public async loadSettings(): Promise<void> {
    const res = await sendBg("GET_SETTINGS");
    if (res?.success && res.settings) {
      this.state.settings = res.settings;
    }
    this.emit();
  }

  public async changePage(page: number): Promise<void> {
    if (page >= 0 && page < this.state.totalPages) {
      this.state.currentPage = page;
      await this.loadQuestions();
    }
  }

  public async refreshFilters(): Promise<void> {
    this.state.currentPage = 0;
    await this.loadQuestions();
  }

  public async setTagFilter(tag: string): Promise<void> {
    this.state.currentPage = 0;
    this.state.activeTagFilter = tag;
    await this.loadQuestions();
  }

  public async setSearch(query: string): Promise<void> {
    this.state.currentPage = 0;
    this.state.searchQuery = query;
    await this.loadQuestions();
  }

  public async updateQuestion(id: string, payload: any): Promise<void> {
    const res = await sendBg("UPDATE_QUESTION", { id, ...payload });
    if (res?.success) {
      await Promise.all([
        this.loadQuestions(),
        this.loadAnalytics(),
        this.loadIntelligence(),
        this.loadHealthReport()
      ]);
    }
  }

  public async deleteQuestion(id: string): Promise<void> {
    const res = await sendBg("DELETE_QUESTION", { id });
    if (res?.success) {
      await Promise.all([
        this.loadQuestions(),
        this.loadAnalytics(),
        this.loadIntelligence(),
        this.loadHealthReport()
      ]);
    }
  }

  public async clearAllData(): Promise<void> {
    const res = await sendBg("CLEAR_ALL_DATA");
    if (res?.success) {
      this.state.currentPage = 0;
      await this.loadAll();
    }
  }

  public async repairDatabase(): Promise<void> {
    const res = await sendBg("REPAIR_DATABASE");
    if (res?.success) {
      await this.loadAll();
    }
  }

  public setSessionStats(sessionTime: string, todayMins: number): void {
    this.state.sessionTime = sessionTime;
    this.state.todayFocusTime = todayMins;
    this.emit();
  }

  private buildFilters(): QuestionFilters {
    const filters: QuestionFilters = {};

    const statusIds = ["f-correct", "f-incorrect", "f-unattempted"];
    const activeStatuses = statusIds
      .filter((id) => (document.getElementById(id) as HTMLInputElement)?.checked)
      .map((id) => (document.getElementById(id) as HTMLInputElement).value as any);

    if (activeStatuses.length < 3) {
      filters.status = activeStatuses;
    }

    const section = (document.getElementById("f-section") as HTMLSelectElement)?.value || "";
    if (section) {
      filters.section = section;
    }

    if (this.state.activeTagFilter) {
      filters.errorTag = this.state.activeTagFilter as any;
    }

    const dateFrom = (document.getElementById("f-date-from") as HTMLInputElement)?.value || "";
    if (dateFrom) {
      filters.dateFrom = dateFrom;
    }

    const dateTo = (document.getElementById("f-date-to") as HTMLInputElement)?.value || "";
    if (dateTo) {
      filters.dateTo = dateTo;
    }

    if (this.state.searchQuery) {
      filters.search = this.state.searchQuery;
    }

    return filters;
  }
}

export const store = new DashboardStore();
