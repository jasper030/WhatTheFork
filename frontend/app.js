import { setOptions, importLibrary } from "@googlemaps/js-api-loader";

const PRICE_LABELS = ["Free", "$", "$$", "$$$", "$$$$"];
const RECENT_PLACES_KEY = "whatthefork:recentPlaceIds";
const MAX_RECENT_PLACES = 8;

function loadRecentPlaceIds() {
  try {
    const raw = window.localStorage.getItem(RECENT_PLACES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string").slice(-MAX_RECENT_PLACES)
      : [];
  } catch {
    return [];
  }
}

function saveRecentPlaceId(placeId, recentIds) {
  if (typeof placeId !== "string" || !placeId) {
    return recentIds;
  }

  const next = [...recentIds.filter((id) => id !== placeId), placeId].slice(
    -MAX_RECENT_PLACES,
  );
  try {
    window.localStorage.setItem(RECENT_PLACES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors (e.g., private browsing quota limits).
  }
  return next;
}

function getCurrentLocation() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => reject(error),
    );
  });
}

function calculateDistanceMeters(from, to) {
  const earthRadiusMeters = 6371000;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(deltaLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

function formatDistance(meters) {
  if (meters < 1000) {
    return `${Math.round(meters)} m away`;
  }
  return `${(meters / 1000).toFixed(1)} km away`;
}

function formatPriceLevel(priceLevel) {
  if (typeof priceLevel !== "number" || !PRICE_LABELS[priceLevel]) {
    return null;
  }
  return PRICE_LABELS[priceLevel];
}

function createBadge(text, className) {
  const badge = document.createElement("span");
  badge.className = className;
  badge.textContent = text;
  return badge;
}

function buildUserMarkerContent() {
  const marker = document.createElement("div");
  marker.className = "user-marker";
  marker.setAttribute("aria-label", "Your location");

  const label = document.createElement("span");
  label.className = "user-marker__label";
  label.textContent = "You";
  marker.appendChild(label);

  const pulse = document.createElement("span");
  pulse.className = "user-marker__pulse";
  marker.appendChild(pulse);

  const ring = document.createElement("span");
  ring.className = "user-marker__ring";
  marker.appendChild(ring);

  const dot = document.createElement("span");
  dot.className = "user-marker__dot";
  marker.appendChild(dot);

  return marker;
}

function buildStoreMarkerContent(name) {
  const marker = document.createElement("div");
  marker.className = "store-marker";
  marker.setAttribute("aria-label", name);

  const label = document.createElement("span");
  label.className = "store-marker__label";
  label.textContent = name;
  marker.appendChild(label);

  const pin = document.createElement("span");
  pin.className = "store-marker__pin";
  marker.appendChild(pin);

  return marker;
}

function isValidPlaceData(data) {
  return (
    data &&
    typeof data === "object" &&
    typeof data.name === "string" &&
    typeof data.address === "string" &&
    data.location &&
    typeof data.location.lat === "number" &&
    typeof data.location.lng === "number"
  );
}

function buildStoreInfoContent(data, userLocation) {
  const container = document.createElement("div");
  container.className = "store-info";

  const title = document.createElement("h3");
  title.className = "store-info__title";
  title.textContent = data.name;
  container.appendChild(title);

  const meta = document.createElement("div");
  meta.className = "store-info__meta";

  if (typeof data.rating === "number") {
    const ratingText =
      typeof data.userRatingsTotal === "number" && data.userRatingsTotal > 0
        ? `★ ${data.rating.toFixed(1)} (${data.userRatingsTotal})`
        : `★ ${data.rating.toFixed(1)}`;
    meta.appendChild(createBadge(ratingText, "store-info__rating"));
  } else {
    meta.appendChild(createBadge("No rating", "store-info__rating"));
  }

  const priceLabel = formatPriceLevel(data.priceLevel);
  if (priceLabel) {
    meta.appendChild(createBadge(priceLabel, "store-info__price"));
  }

  if (typeof data.openNow === "boolean") {
    const statusText = data.openNow ? "Open now" : "Closed";
    const statusClass = data.openNow
      ? "store-info__status store-info__status--open"
      : "store-info__status store-info__status--closed";
    meta.appendChild(createBadge(statusText, statusClass));
  }

  container.appendChild(meta);

  if (Array.isArray(data.types) && data.types.length > 0) {
    const tags = document.createElement("div");
    tags.className = "store-info__tags";
    data.types.forEach((tag) => {
      tags.appendChild(createBadge(tag, "store-info__tag"));
    });
    container.appendChild(tags);
  }

  if (data.address) {
    const address = document.createElement("p");
    address.className = "store-info__text";
    address.textContent = data.address;
    container.appendChild(address);
  }

  const distance = document.createElement("p");
  distance.className = "store-info__text store-info__distance";
  distance.textContent = formatDistance(
    calculateDistanceMeters(userLocation, data.location),
  );
  container.appendChild(distance);

  if (
    typeof data.googleMapsUrl === "string" &&
    data.googleMapsUrl.startsWith("https://www.google.com/maps/")
  ) {
    const mapsLink = document.createElement("a");
    mapsLink.className = "store-info__link";
    mapsLink.href = data.googleMapsUrl;
    mapsLink.target = "_blank";
    mapsLink.rel = "noopener noreferrer";
    mapsLink.textContent = "Open in Google Maps";
    container.appendChild(mapsLink);
  }

  return container;
}

function setupCuisineControls(chipsContainer, keywordInput, onSubmit) {
  let selectedKeyword = "";
  const chips = Array.from(chipsContainer.querySelectorAll(".cuisine-chip"));

  const setActiveChip = (targetChip) => {
    chips.forEach((chip) => {
      const isActive = chip === targetChip;
      chip.classList.toggle("cuisine-chip--active", isActive);
      chip.setAttribute("aria-pressed", String(isActive));
    });
  };

  chipsContainer.addEventListener("click", (event) => {
    const chip = event.target.closest(".cuisine-chip");
    if (!chip) {
      return;
    }
    selectedKeyword = chip.dataset.keyword || "";
    keywordInput.value = "";
    setActiveChip(chip);
  });

  keywordInput.addEventListener("input", () => {
    const customKeyword = keywordInput.value.trim();
    if (customKeyword) {
      selectedKeyword = customKeyword;
      setActiveChip(null);
    } else {
      selectedKeyword = "";
      setActiveChip(chips[0] || null);
    }
  });

  keywordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    }
  });

  return () => selectedKeyword;
}

async function main() {
  const statusEl = document.getElementById("statusMessage");
  const getFoodButton = document.getElementById("getFood");
  const chipsContainer = document.getElementById("cuisineChips");
  const keywordInput = document.getElementById("keywordInput");
  const openNowToggle = document.getElementById("openNowToggle");

  let recentPlaceIds = loadRecentPlaceIds();
  let openNowOnly = false;

  openNowToggle.addEventListener("click", () => {
    openNowOnly = !openNowOnly;
    openNowToggle.classList.toggle("toggle-chip--active", openNowOnly);
    openNowToggle.setAttribute("aria-pressed", String(openNowOnly));
  });

  const setStatus = (message, isError = false) => {
    statusEl.textContent = message;
    statusEl.classList.toggle("status-message--error", isError);
  };

  const mapKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  setOptions({ key: mapKey });

  const { Map, InfoWindow } = await importLibrary("maps");
  const { AdvancedMarkerElement } = await importLibrary("marker");

  let currentLocation;
  try {
    currentLocation = await getCurrentLocation();
  } catch (err) {
    setStatus(`Could not get your location: ${err.message}`, true);
    getFoodButton.disabled = true;
    return;
  }

  const mapEl = document.getElementById("map");
  const map = new Map(mapEl, {
    center: currentLocation,
    zoom: 14,
    mapId: "STORE_MAP",
  });

  // Show user position
  new AdvancedMarkerElement({
    map,
    position: currentLocation,
    content: buildUserMarkerContent(),
    title: "You",
  });

  let storeMarker = null;
  let storeInfo = null;

  const fetchRecommendation = () => {
    const apiUrl = import.meta.env.VITE_API_URL || "/.netlify/functions/";
    const keyword = getSelectedKeyword().trim();
    const params = new URLSearchParams({
      lat: String(currentLocation.lat),
      lng: String(currentLocation.lng),
    });

    if (keyword) {
      params.set("keyword", keyword);
    }

    if (openNowOnly) {
      params.set("openNow", "true");
    }

    if (recentPlaceIds.length > 0) {
      params.set("exclude", recentPlaceIds.join(","));
    }

    getFoodButton.disabled = true;
    getFoodButton.textContent = "Finding…";
    setStatus("");

    fetch(`${apiUrl}get_food?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (isValidPlaceData(data)) {
          recentPlaceIds = saveRecentPlaceId(data.placeId, recentPlaceIds);

          if (storeInfo !== null) {
            storeInfo.close();
          }
          if (storeMarker !== null) {
            storeMarker.map = null;
          }

          const position = {
            lat: data.location.lat,
            lng: data.location.lng,
          };

          storeMarker = new AdvancedMarkerElement({
            map,
            position,
            content: buildStoreMarkerContent(data.name),
            title: data.name,
          });

          map.panTo(position);

          storeInfo = new InfoWindow({
            content: buildStoreInfoContent(data, currentLocation),
            headerContent: "Store information",
          });

          storeInfo.open({
            anchor: storeMarker,
            map,
          });
        } else if (
          data &&
          typeof data === "object" &&
          typeof data.message === "string"
        ) {
          setStatus(data.message);
        } else {
          setStatus("No valid restaurant data found.", true);
        }
      })
      .catch((error) => {
        setStatus(`Error: ${error.message}`, true);
      })
      .finally(() => {
        getFoodButton.disabled = false;
        getFoodButton.textContent = "Get Food";
      });
  };

  const getSelectedKeyword = setupCuisineControls(
    chipsContainer,
    keywordInput,
    fetchRecommendation,
  );

  getFoodButton.addEventListener("click", fetchRecommendation);
}

main();
