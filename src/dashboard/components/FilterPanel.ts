/**
 * FilterPanel.ts — Sidebar Filter Controller Component
 */

import { store } from "../store/DashboardStore";
import { debounce } from "../../common/utils";

export class FilterPanel {
  public static init(): void {
    const btnApplyFilter = document.getElementById("btn-apply-filter");
    if (btnApplyFilter) {
      btnApplyFilter.addEventListener("click", () => {
        store.refreshFilters();
      });
    }

    const searchInput = document.getElementById("search-input") as HTMLInputElement;
    if (searchInput) {
      searchInput.addEventListener(
        "input",
        debounce((e: Event) => {
          const query = (e.target as HTMLInputElement).value;
          store.setSearch(query);
        }, 250)
      );
    }

    document.querySelectorAll(".tag-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = (btn as HTMLElement).dataset.tag || "";
        store.setTagFilter(tag);
      });
    });

    // Subscribe to state to sync UI controls in case of programmatic reset or change
    store.subscribe((state) => {
      document.querySelectorAll(".tag-filter-btn").forEach((btn) => {
        const tag = (btn as HTMLElement).dataset.tag || "";
        btn.classList.toggle("active", tag === state.activeTagFilter);
      });

      if (searchInput && document.activeElement !== searchInput) {
        searchInput.value = state.searchQuery;
      }
    });
  }
}
