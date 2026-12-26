/**
 * Geocodificação Nominatim (OpenStreetMap) para Belo Horizonte
 * e cálculo de rotas reais via OSRM (router.project-osrm.org).
 */
window.AzimuteRouting = (() => {
  const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
  const OSRM_URL = "https://router.project-osrm.org/route/v1/driving";

  // Bounding box aproximado da Região Metropolitana de Belo Horizonte
  const BH_VIEWBOX = "-44.09,-19.76,-43.84,-20.06";

  // Pontos pré-configurados com coordenadas de respaldo em Belo Horizonte
  const PRESETS = {
    ORIGIN_PERIMETRAL: {
      label: "Rua Perimetral, 930 - Prado, Belo Horizonte",
      query: "Rua Perimetral 930, Prado, Belo Horizonte",
      coords: [-43.9634, -19.9278]
    },
    DEST_5_BPM: {
      label: "5º BPM - Belo Horizonte",
      query: "5 Batalhao da Policia Militar, Belo Horizonte",
      coords: [-43.9922, -19.9344]
    },
    DEST_EFSD: {
      label: "EFSD - Escola de Formação de Soldados (Prado, BH)",
      query: "Escola de Formacao de Soldados PMMG, Prado, Belo Horizonte",
      coords: [-43.9652, -19.9234]
    }
  };

  async function searchBH(query, limit = 5) {
    const clean = (query || "").trim();
    if (!clean) return [];

    const q = /belo horizonte/i.test(clean)
      ? clean
      : `${clean}, Belo Horizonte, MG, Brasil`;

    const params = new URLSearchParams({
      q,
      format: "json",
      addressdetails: "1",
      limit: String(limit),
      viewbox: BH_VIEWBOX,
      bounded: "1",
      "accept-language": "pt-BR"
    });

    const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: { Accept: "application/json" }
    });

    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status}`);
    }

    const data = await res.json();
    return data.map((item) => ({
      displayName: item.display_name,
      shortName: buildShortName(item),
      coords: [parseFloat(item.lon), parseFloat(item.lat)]
    }));
  }

  function buildShortName(item) {
    const addr = item.address || {};
    const road = addr.road || addr.pedestrian || addr.suburb || item.name || "";
    const num = addr.house_number ? `, ${addr.house_number}` : "";
    const hood = addr.suburb || addr.neighbourhood || addr.quarter || "";
    if (road && hood) return `${road}${num} - ${hood}`;
    if (road) return `${road}${num}`;
    return item.display_name.split(",").slice(0, 2).join(", ");
  }

  async function resolvePresetPoint(preset) {
    try {
      const results = await searchBH(preset.query, 1);
      if (results.length > 0) {
        return {
          label: preset.label,
          coords: results[0].coords
        };
      }
    } catch (_) {
      // Usa coordenada de respaldo caso o Nominatim esteja indisponível
    }
    return {
      label: preset.label,
      coords: preset.coords
    };
  }

  async function fetchRoute(originCoords, destCoords) {
    const coordStr = `${originCoords[0]},${originCoords[1]};${destCoords[0]},${destCoords[1]}`;
    const url = `${OSRM_URL}/${coordStr}?overview=full&geometries=geojson&steps=true`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data.code !== "Ok" || !data.routes || !data.routes.length) {
      throw new Error("Nenhuma rota encontrada entre os pontos selecionados.");
    }

    const route = data.routes[0];
    const leg = route.legs[0];

    const steps = (leg.steps || []).map((step) => ({
      distance: step.distance,
      duration: step.duration,
      name: step.name || "Via sem nome",
      maneuverLocation: step.maneuver.location,
      type: step.maneuver.type,
      modifier: step.maneuver.modifier || "",
      instruction: formatInstruction(step.maneuver.type, step.maneuver.modifier),
      icon: mapManeuverIcon(step.maneuver.type, step.maneuver.modifier)
    }));

    return {
      coordinates: route.geometry.coordinates,
      distance: route.distance,
      duration: route.duration,
      steps
    };
  }

  function formatInstruction(type, modifier) {
    if (type === "arrive") return "Você chegou ao destino";
    if (type === "depart") return "Siga pela via";
    if (type === "roundabout" || type === "rotary") {
      return "Na rotatória, pegue a saída";
    }
    if (type === "fork") {
      if (modifier && modifier.includes("left")) {
        return "Bifurcação à frente • Mantenha-se à esquerda";
      }
      if (modifier && modifier.includes("right")) {
        return "Bifurcação à frente • Mantenha-se à direita";
      }
      return "Bifurcação à frente";
    }
    if (type === "merge") {
      return "Incorpore-se à via";
    }

    switch (modifier) {
      case "left":
        return "Vire à esquerda";
      case "sharp left":
        return "Curva acentuada à esquerda";
      case "slight left":
        return "Mantenha-se à esquerda";
      case "right":
        return "Vire à direita";
      case "sharp right":
        return "Curva acentuada à direita";
      case "slight right":
        return "Mantenha-se à direita";
      case "uturn":
        return "Faça o retorno";
      case "straight":
      default:
        return "Siga em frente";
    }
  }

  function mapManeuverIcon(type, modifier) {
    if (type === "arrive") return "arrive";
    if (type === "roundabout" || type === "rotary") return "roundabout";
    if (modifier === "uturn") return "uturn";
    if (modifier && modifier.includes("left")) {
      return modifier.includes("slight") ? "slight-left" : "left";
    }
    if (modifier && modifier.includes("right")) {
      return modifier.includes("slight") ? "slight-right" : "right";
    }
    return "straight";
  }

  return {
    PRESETS,
    searchBH,
    resolvePresetPoint,
    fetchRoute
  };
})();
