import React, { useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import { getCountryByNumericId, getCountryByCode, type CountryInfo } from '../data/countries';

interface PixelWorldMapProps {
  votes: Record<string, number>;
  homelandCode: string;
  selectedCountryCode: string;
  topRankedCodes: string[];
  onSelectCountry: (country: CountryInfo) => void;
  recentPulseCode?: string | null;
}

interface CountryFeature {
  id?: string | number;
  type: 'Feature';
  properties: { name?: string };
  geometry: GeoJSON.Geometry;
  pathD: string;
  centroid: [number, number] | null;
  country?: CountryInfo;
}

const MAP_WIDTH = 920;
const MAP_HEIGHT = 480;

export const PixelWorldMap: React.FC<PixelWorldMapProps> = ({
  votes,
  homelandCode,
  selectedCountryCode,
  topRankedCodes,
  onSelectCountry,
  recentPulseCode,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hovered, setHovered] = useState<{ country: CountryInfo; x: number; y: number } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    moved: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);

  const { features, graticuleBox } = useMemo(() => {
    const topology = worldAtlas as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    const geojson = feature(topology, topology.objects.countries);

    const projection = geoNaturalEarth1()
      .scale(172)
      .translate([MAP_WIDTH / 2, MAP_HEIGHT / 2 + 16]);

    const pathGenerator = geoPath(projection);

    const parsed: CountryFeature[] = geojson.features
      .filter((f) => String(f.id) !== '010')
      .map((f) => {
        const d = pathGenerator(f as GeoJSON.Feature) || '';
        const c = pathGenerator.centroid(f as GeoJSON.Feature);
        const validCentroid: [number, number] | null =
          c && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[0], c[1]] : null;
        return {
          ...f,
          pathD: d,
          centroid: validCentroid,
          country: getCountryByNumericId(f.id),
        };
      })
      .filter((f) => f.pathD.length > 0);

    return {
      features: parsed,
      graticuleBox: { width: MAP_WIDTH, height: MAP_HEIGHT },
    };
  }, []);

  const maxVotes = useMemo(() => {
    let max = 0;
    for (const v of Object.values(votes)) {
      if (v > max) max = v;
    }
    return max;
  }, [votes]);

  const rankMap = useMemo(() => {
    const map: Record<string, number> = {};
    topRankedCodes.forEach((code, idx) => {
      map[code] = idx + 1;
    });
    return map;
  }, [topRankedCodes]);

  const getCountryFill = (country?: CountryInfo): string => {
    if (!country) return '#d8e8c8';
    const count = votes[country.code] || 0;
    const rank = rankMap[country.code];

    if (country.code === selectedCountryCode) {
      return '#fde047';
    }
    if (rank === 1 && count > 0) return '#ff4d4d';
    if (rank && rank <= 3 && count > 0) return '#fb923c';
    if (rank && rank <= 10 && count > 0) return '#facc15';
    if (count > 0) {
      const ratio = maxVotes > 0 ? count / maxVotes : 0;
      return ratio > 0.25 ? '#22c55e' : '#86efac';
    }
    return '#dcfce7';
  };

  const clampPan = (nx: number, ny: number, z: number) => {
    const maxX = ((z - 1) * MAP_WIDTH) / 2 + 80;
    const maxY = ((z - 1) * MAP_HEIGHT) / 2 + 60;
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const handleZoomBy = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(5, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleFocusHomeland = () => {
    const target = features.find((f) => f.country?.code === homelandCode);
    if (!target || !target.centroid) {
      handleReset();
      return;
    }
    const targetZoom = 2.6;
    const dx = (MAP_WIDTH / 2 - target.centroid[0]) * targetZoom;
    const dy = (MAP_HEIGHT / 2 - target.centroid[1]) * targetZoom;
    setZoom(targetZoom);
    setPan(clampPan(dx, dy, targetZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const scaleX = MAP_WIDTH / Math.max(rect.width, 1);
      const scaleY = MAP_HEIGHT / Math.max(rect.height, 1);
      setPan(
        clampPan(
          dragRef.current.startPanX + dx * scaleX,
          dragRef.current.startPanY + dy * scaleY,
          zoom,
        ),
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.35 : -0.35;
    handleZoomBy(step);
  };

  const homelandFeature = features.find((f) => f.country?.code === homelandCode);
  const leaderCode = topRankedCodes[0];
  const leaderFeature =
    leaderCode && votes[leaderCode] > 0
      ? features.find((f) => f.country?.code === leaderCode)
      : undefined;
  const homelandInfo = getCountryByCode(homelandCode);

  return (
    <div className="pixel-card overflow-hidden flex flex-col">
      {/* Map top strip */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white border-b-2 border-zinc-900">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
            Interactive World Map
          </h2>
          <p className="text-xs text-zinc-600 truncate">
            Tap any country on the map to inspect or vote for it
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleFocusHomeland}
            title="Find my country"
            className="pixel-btn min-h-[40px] min-w-[40px] px-2.5 bg-amber-300 hover:bg-amber-200 text-zinc-900 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{homelandInfo?.flag} My Country</span>
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="relative w-full aspect-[16/10] sm:aspect-[16/9] pixel-ocean-bg overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
      >
        <svg
          viewBox={`0 0 ${graticuleBox.width} ${graticuleBox.height}`}
          className="w-full h-full block"
          shapeRendering="crispEdges"
          aria-label="Interactive pixel world map"
        >
          <g
            transform={`translate(${MAP_WIDTH / 2 + pan.x}, ${MAP_HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-MAP_WIDTH / 2}, ${-MAP_HEIGHT / 2})`}
          >
            <line
              x1={0}
              y1={MAP_HEIGHT / 2 + 16}
              x2={MAP_WIDTH}
              y2={MAP_HEIGHT / 2 + 16}
              stroke="rgba(24,24,27,0.12)"
              strokeDasharray="6 6"
              strokeWidth={1 / zoom}
            />
            <line
              x1={MAP_WIDTH / 2}
              y1={0}
              x2={MAP_WIDTH / 2}
              y2={MAP_HEIGHT}
              stroke="rgba(24,24,27,0.12)"
              strokeDasharray="6 6"
              strokeWidth={1 / zoom}
            />

            {features.map((feat, idx) => {
              const country = feat.country;
              const isSelected = Boolean(country && country.code === selectedCountryCode);
              const isHomeland = Boolean(country && country.code === homelandCode);
              const isPulsing = Boolean(country && country.code === recentPulseCode);
              const fill = getCountryFill(country);

              return (
                <path
                  key={`${feat.id ?? 'x'}-${idx}`}
                  d={feat.pathD}
                  fill={isPulsing ? '#fde047' : fill}
                  stroke={isSelected ? '#2563eb' : isHomeland ? '#18181b' : '#18181b'}
                  strokeWidth={(isSelected ? 2.4 : isHomeland ? 1.6 : 0.75) / zoom}
                  className={
                    country
                      ? 'transition-colors duration-150 cursor-pointer hover:brightness-105'
                      : 'opacity-80'
                  }
                  onMouseEnter={(e) => {
                    if (!country || !containerRef.current) return;
                    const rect = containerRef.current.getBoundingClientRect();
                    setHovered({
                      country,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  onMouseMove={(e) => {
                    if (!country || !containerRef.current) return;
                    const rect = containerRef.current.getBoundingClientRect();
                    setHovered({
                      country,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (dragRef.current.moved || !country) return;
                    onSelectCountry(country);
                  }}
                />
              );
            })}

            {leaderFeature?.centroid && (
              <g
                transform={`translate(${leaderFeature.centroid[0]}, ${leaderFeature.centroid[1]}) scale(${1 / Math.sqrt(zoom)})`}
                className="pointer-events-none"
              >
                <rect
                  x={-11}
                  y={-22}
                  width={22}
                  height={18}
                  rx={4}
                  fill="#fbbf24"
                  stroke="#18181b"
                  strokeWidth={2}
                />
                <text
                  x={0}
                  y={-9}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={800}
                  fill="#18181b"
                >
                  👑
                </text>
              </g>
            )}

            {homelandFeature?.centroid && (
              <g
                transform={`translate(${homelandFeature.centroid[0]}, ${homelandFeature.centroid[1]}) scale(${1 / Math.sqrt(zoom)})`}
                className="pointer-events-none"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={5}
                  fill="#2563eb"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <rect
                  x={-13}
                  y={-26}
                  width={26}
                  height={19}
                  rx={4}
                  fill="#ffffff"
                  stroke="#18181b"
                  strokeWidth={2}
                />
                <text x={0} y={-12} textAnchor="middle" fontSize={12}>
                  {homelandFeature.country?.flag}
                </text>
              </g>
            )}
          </g>
        </svg>

        {hovered && (
          <div
            className="hidden sm:block pointer-events-none absolute z-20 px-2.5 py-1.5 bg-white border-2 border-zinc-900 rounded-lg shadow-[3px_3px_0_#18181b] text-xs font-bold whitespace-nowrap"
            style={{
              left: `${Math.min(hovered.x + 12, 680)}px`,
              top: `${Math.max(hovered.y - 36, 8)}px`,
            }}
          >
            <span>{hovered.country.flag} {hovered.country.name}</span>
            <span className="text-zinc-400 mx-1.5">·</span>
            <span className="font-mono tabular-nums text-blue-700">
              {(votes[hovered.country.code] || 0).toLocaleString('en-US')} votes
            </span>
          </div>
        )}

        <div className="absolute right-2.5 bottom-2.5 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => handleZoomBy(0.55)}
            aria-label="Zoom in map"
            className="pixel-btn w-11 h-11 bg-white hover:bg-zinc-50 flex items-center justify-center text-zinc-900 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomBy(-0.55)}
            aria-label="Zoom out map"
            className="pixel-btn w-11 h-11 bg-white hover:bg-zinc-50 flex items-center justify-center text-zinc-900 cursor-pointer"
          >
            <Minus className="w-5 h-5" />
          </button>
          {zoom > 1.05 && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset map zoom"
              className="pixel-btn w-11 h-11 bg-amber-300 hover:bg-amber-200 flex items-center justify-center text-zinc-900 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="absolute left-2.5 bottom-2.5 z-10 bg-white/95 border-2 border-zinc-900 rounded-lg px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-2.5 shadow-[2px_2px_0_#18181b]">
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="w-3 h-3 inline-block border border-zinc-900 bg-[#86efac]" />
            Active
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="w-3 h-3 inline-block border border-zinc-900 bg-[#facc15]" />
            Top 10
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="w-3 h-3 inline-block border border-zinc-900 bg-[#ff4d4d]" />
            Leader
          </span>
        </div>
      </div>
    </div>
  );
};
