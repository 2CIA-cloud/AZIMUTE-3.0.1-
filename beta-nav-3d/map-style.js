/**
 * Estilo vetorial escuro customizado AZIMUTE para MapLibre GL JS.
 * Base #08080A / #0D0D0D, vias em grafite/cinza escuro, edifícios 3D e destaques em #C5A869.
 * Utiliza tiles vetoriais gratuitos OpenFreeMap (schema OpenMapTiles), sem chave de API.
 */
window.AzimuteMapStyle = (() => {
  function createDarkVectorStyle() {
    return {
      version: 8,
      name: "Azimute Dark 3D",
      sources: {
        openmaptiles: {
          type: "vector",
          url: "https://tiles.openfreemap.org/planet"
        }
      },
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      layers: [
        {
          id: "background",
          type: "background",
          paint: {
            "background-color": "#08080a"
          }
        },
        {
          id: "landuse-urban",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landuse",
          filter: ["in", "class", "residential", "commercial", "industrial", "suburb"],
          paint: {
            "fill-color": "#0c0c10",
            "fill-opacity": 0.85
          }
        },
        {
          id: "park",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "park",
          paint: {
            "fill-color": "#0b110d",
            "fill-opacity": 0.7
          }
        },
        {
          id: "water",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "water",
          paint: {
            "fill-color": "#05080d"
          }
        },
        {
          id: "waterway",
          type: "line",
          source: "openmaptiles",
          "source-layer": "waterway",
          paint: {
            "line-color": "#0b111c",
            "line-width": 1.5
          }
        },
        {
          id: "road-minor-casing",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          filter: ["in", "class", "minor", "service", "track"],
          layout: {
            "line-cap": "round",
            "line-join": "round"
          },
          paint: {
            "line-color": "#111116",
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 16, 8, 19, 16]
          }
        },
        {
          id: "road-minor",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          filter: ["in", "class", "minor", "service", "track"],
          layout: {
            "line-cap": "round",
            "line-join": "round"
          },
          paint: {
            "line-color": "#1d1d24",
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 16, 6, 19, 13]
          }
        },
        {
          id: "road-secondary",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          filter: ["in", "class", "secondary", "tertiary"],
          layout: {
            "line-cap": "round",
            "line-join": "round"
          },
          paint: {
            "line-color": "#26262f",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 15, 6, 18, 14]
          }
        },
        {
          id: "road-primary-casing",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          filter: ["in", "class", "primary", "trunk", "motorway"],
          layout: {
            "line-cap": "round",
            "line-join": "round"
          },
          paint: {
            "line-color": "rgba(197, 168, 105, 0.22)",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 15, 9, 18, 20]
          }
        },
        {
          id: "road-primary",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          filter: ["in", "class", "primary", "trunk", "motorway"],
          layout: {
            "line-cap": "round",
            "line-join": "round"
          },
          paint: {
            "line-color": "#2f2f39",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 15, 6.5, 18, 16]
          }
        },
        {
          id: "buildings-3d",
          type: "fill-extrusion",
          source: "openmaptiles",
          "source-layer": "building",
          minzoom: 14,
          paint: {
            "fill-extrusion-color": "#131318",
            "fill-extrusion-height": [
              "coalesce",
              ["get", "render_height"],
              12
            ],
            "fill-extrusion-base": [
              "coalesce",
              ["get", "render_min_height"],
              0
            ],
            "fill-extrusion-opacity": 0.88
          }
        },
        {
          id: "road-labels",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "transportation_name",
          minzoom: 13.5,
          layout: {
            "symbol-placement": "line",
            "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
            "text-font": ["Noto Sans Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 17, 12.5],
            "text-max-angle": 30
          },
          paint: {
            "text-color": "#8d8d99",
            "text-halo-color": "#08080a",
            "text-halo-width": 1.6
          }
        },
        {
          id: "place-labels",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "place",
          filter: ["in", "class", "suburb", "neighbourhood", "quarter"],
          minzoom: 12,
          layout: {
            "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
            "text-font": ["Noto Sans Bold"],
            "text-size": 11,
            "text-transform": "uppercase",
            "text-letter-spacing": 0.12
          },
          paint: {
            "text-color": "rgba(197, 168, 105, 0.72)",
            "text-halo-color": "#08080a",
            "text-halo-width": 1.8
          }
        }
      ]
    };
  }

  function createFallbackRasterStyle() {
    return {
      version: 8,
      name: "Azimute Dark Fallback",
      sources: {
        cartoDark: {
          type: "raster",
          tiles: [
            "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
            "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
          ],
          tileSize: 256
        }
      },
      layers: [
        {
          id: "carto-dark-layer",
          type: "raster",
          source: "cartoDark"
        }
      ]
    };
  }

  return {
    createDarkVectorStyle,
    createFallbackRasterStyle
  };
})();
