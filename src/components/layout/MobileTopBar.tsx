"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { isFavorite, type FavoritePlace } from "@/lib/location/favorites";
import type { ChosenLocation } from "@/lib/location/persist";
import type { RegionScope } from "@/lib/region/constants";

import { GeolocationButton, type GeolocationResult } from "../GeolocationButton";
import {
  IconClose,
  IconDotsHorizontal,
  IconSearch,
  IconShare,
  IconStar,
} from "../icons/ChromeIcons";
import { LocationSearch } from "../LocationSearch";
import { ThemeToggle } from "../ThemeToggle";

type MobileTopBarProps = {
  location: ChosenLocation | null;
  region: RegionScope;
  loading: boolean;
  searching: boolean;
  favorites: FavoritePlace[];
  inputRef: RefObject<HTMLInputElement | null>;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  onSelectLocation: (place: {
    name: string;
    latitude: number;
    longitude: number;
  }) => void;
  onSelectFavorite: (place: FavoritePlace) => void;
  onRemoveFavorite: (place: FavoritePlace) => void;
  onUndoRemoveFavorite: (place: FavoritePlace) => void;
  onRegionChange: (region: RegionScope) => void;
  onToggleFavorite: () => void;
  onShare: () => void;
  onGeoResult: (result: GeolocationResult) => void;
  onGeoError: (message: string | null) => void;
};

export function MobileTopBar({
  location,
  region,
  loading,
  searching,
  favorites,
  inputRef,
  onOpenSearch,
  onCloseSearch,
  onSelectLocation,
  onSelectFavorite,
  onRemoveFavorite,
  onUndoRemoveFavorite,
  onRegionChange,
  onToggleFavorite,
  onShare,
  onGeoResult,
  onGeoError,
}: MobileTopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const showSearch = searching || !location;
  const saved = location ? isFavorite(favorites, location) : false;

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={rootRef} className="mobile-top-bar" data-testid="mobile-top-bar">
      {showSearch ? (
        <div className="map-first-search-row" data-testid="mobile-search-row">
          <LocationSearch
            onSelect={(place) => {
              onSelectLocation(place);
              onCloseSearch();
            }}
            disabled={loading}
            selectedPlaceName={location?.name ?? null}
            inputRef={inputRef}
            favorites={favorites}
            onSelectFavorite={(place) => {
              onSelectFavorite(place);
              onCloseSearch();
            }}
            onRemoveFavorite={onRemoveFavorite}
            onUndoRemoveFavorite={onUndoRemoveFavorite}
            region={region}
          />
          {location ? (
            <button
              type="button"
              className="map-first-chrome-icon-button focus-ring"
              aria-label="Zoeken sluiten"
              data-testid="mobile-search-close"
              onClick={onCloseSearch}
            >
              <IconClose />
            </button>
          ) : (
            <GeolocationButton
              disabled={loading}
              onError={onGeoError}
              onResult={onGeoResult}
              variant="icon"
              region={region}
            />
          )}
        </div>
      ) : (
        <div className="mobile-top-bar__compact" data-testid="top-panel-compact">
          <button
            type="button"
            className="mobile-top-bar__search-trigger focus-ring"
            onClick={() => {
              setMenuOpen(false);
              onOpenSearch();
            }}
            aria-label={`Plaats wijzigen, huidig: ${location.name}`}
            data-testid="top-panel-search"
          >
            <IconSearch className="h-[18px] w-[18px] shrink-0 text-[var(--muted)]" />
            <span
              className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
              data-testid="top-panel-place"
            >
              {location.name}
            </span>
            <span className="shrink-0 text-xs font-medium text-[var(--muted)]">
              {region === "eu" ? "EU · Zoek" : "Zoek"}
            </span>
          </button>

          <button
            type="button"
            className="map-first-chrome-icon-button focus-ring"
            aria-label="Menu met regio, favoriet, delen en thema"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            data-testid="mobile-menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <IconDotsHorizontal />
          </button>
        </div>
      )}

      {menuOpen && !showSearch ? (
        <div
          role="dialog"
          aria-label="Opties en instellingen"
          className="mobile-top-bar__menu"
          data-testid="mobile-action-menu"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--muted)]">
              Kaartregio
            </span>
            <div
              className="region-switcher"
              role="tablist"
              aria-label="Kaartregio"
              data-testid="region-switcher"
            >
              <button
                type="button"
                role="tab"
                aria-selected={region === "nl"}
                className={`region-switcher__btn focus-ring ${
                  region === "nl" ? "region-switcher__btn--active" : ""
                }`}
                onClick={() => {
                  onRegionChange("nl");
                  setMenuOpen(false);
                }}
                data-testid="region-nl"
              >
                Nederland
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={region === "eu"}
                className={`region-switcher__btn focus-ring ${
                  region === "eu" ? "region-switcher__btn--active" : ""
                }`}
                onClick={() => {
                  onRegionChange("eu");
                  setMenuOpen(false);
                }}
                data-testid="region-eu"
              >
                Europa
              </button>
            </div>
          </div>

          <div className="h-px bg-[var(--border)]" aria-hidden="true" />

          <div className="flex flex-col gap-1">
            <GeolocationButton
              disabled={loading}
              onError={onGeoError}
              onResult={(res) => {
                onGeoResult(res);
                if (res.ok) {
                  setMenuOpen(false);
                }
              }}
              variant="default"
              region={region}
            />

            <button
              type="button"
              onClick={() => {
                onToggleFavorite();
                setMenuOpen(false);
              }}
              data-testid="favorite-toggle"
              aria-pressed={saved}
              className="focus-ring flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)]"
            >
              <IconStar
                className={`h-4 w-4 shrink-0 ${
                  saved ? "text-[var(--accent)]" : "text-[var(--muted)]"
                }`}
                filled={saved}
              />
              <span>
                {saved ? "Verwijder uit favorieten" : "Bewaar als favoriet"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onShare();
                setMenuOpen(false);
              }}
              disabled={!location}
              data-testid="share-link"
              className="focus-ring flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-50"
            >
              <IconShare className="h-4 w-4 shrink-0 text-[var(--muted)]" />
              <span>Deel weerlink</span>
            </button>
          </div>

          <div className="h-px bg-[var(--border)]" aria-hidden="true" />

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">
              Thema
            </span>
            <ThemeToggle />
          </div>
        </div>
      ) : null}
    </div>
  );
}
