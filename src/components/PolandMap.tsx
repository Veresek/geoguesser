"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapContainer } from "react-leaflet/MapContainer";
import { TileLayer } from "react-leaflet/TileLayer";
import { Polygon } from "react-leaflet/Polygon";
import { Rectangle } from "react-leaflet/Rectangle";
import { CircleMarker } from "react-leaflet/CircleMarker";
import { Polyline } from "react-leaflet/Polyline";
import { Tooltip } from "react-leaflet/Tooltip";
import { useMap, useMapEvents } from "react-leaflet/hooks";
import polandOutline from "@/data/poland-outline.json";
import { ROUNDS_PER_GAME, type PublicTargetCity, type GuessResponse } from "@/lib/game-types";

export type { PublicTargetCity };

type RoundSummary = {
	round: number;
	city: string;
	distanceKm: number;
	score: number;
	lat: number;
	lng: number;
};

const polandPolygon = polandOutline as [number, number][];

const polandBounds: [[number, number], [number, number]] = [
	[48.9, 13.9],
	[55.0, 24.3],
];
type GeographicBounds = [[number, number], [number, number]];

const outsidePoland: [number, number][][] = [
	[
		[-85, -180],
		[-85, 180],
		[85, 180],
		[85, -180],
		[-85, -180],
	],
	polandPolygon,
];

const fallbackTileUrl =
	"https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png";

function formatDistance(distanceKm: number): string {
	if (distanceKm < 1) {
		return `${Math.round(distanceKm * 1000)} m`;
	}
	return `${distanceKm.toFixed(1).replace(".", ",")} km`;
}

function isPointInPoland([lat, lng]: [number, number]): boolean {
	let inside = false;

	for (
		let i = 0, j = polandPolygon.length - 1;
		i < polandPolygon.length;
		j = i++
	) {
		const [latI, lngI] = polandPolygon[i];
		const [latJ, lngJ] = polandPolygon[j];

		const intersects =
			lngI > lng !== lngJ > lng &&
			lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI;

		if (intersects) {
			inside = !inside;
		}
	}

	return inside;
}

function MapZoomBounds() {
	const map = useMap();

	useEffect(() => {
		const updateMinZoom = () => {
			map.setMinZoom(0);
			const initialZoom = map.getBoundsZoom(polandBounds);
			map.setMinZoom(initialZoom);
		};

		updateMinZoom();
		map.on("resize", updateMinZoom);
		return () => {
			map.off("resize", updateMinZoom);
		};
	}, [map]);

	return null;
}

function MapRoundReset({ resetToken }: { resetToken: string }) {
	const map = useMap();
	const isFirstMount = useRef(true);

	useEffect(() => {
		if (isFirstMount.current) {
			isFirstMount.current = false;
			return;
		}
		map.fitBounds(polandBounds);
	}, [map, resetToken]);

	return null;
}

function MapViewportTracker({
	onChange,
}: {
	onChange: (bounds: GeographicBounds) => void;
}) {
	const map = useMap();

	useEffect(() => {
		const updateBounds = () => {
			const bounds = map.getBounds();
			onChange([
				[bounds.getSouth(), bounds.getWest()],
				[bounds.getNorth(), bounds.getEast()],
			]);
		};

		updateBounds();
		map.on("moveend", updateBounds);
		map.on("resize", updateBounds);
		return () => {
			map.off("moveend", updateBounds);
			map.off("resize", updateBounds);
		};
	}, [map, onChange]);

	return null;
}

function MapOverview({
	viewBounds,
	tileUrl,
}: {
	viewBounds: GeographicBounds;
	tileUrl: string;
}) {
	return (
		<div
			role="img"
			aria-label="Mapa Polski z zaznaczonym obszarem aktualnie widocznym na dużej mapie"
			className="fixed top-20 right-3 bottom-auto z-[1000] h-24 w-36 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg sm:top-auto sm:right-5 sm:bottom-24 sm:h-40 sm:w-60">
			<MapContainer
				bounds={polandBounds}
				zoomControl={false}
				attributionControl={false}
				scrollWheelZoom={false}
				doubleClickZoom={false}
				dragging={false}
				touchZoom={false}
				keyboard={false}
				className="h-full w-full">
				<TileLayer url={tileUrl} />
				<Polygon
					positions={polandPolygon}
					pathOptions={{
						color: "#047857",
						weight: 1,
						fillColor: "#a7f3d0",
						fillOpacity: 0.25,
						interactive: false,
					}}
				/>
				<Rectangle
					bounds={viewBounds}
					pathOptions={{
						color: "#1d4ed8",
						weight: 2,
						fillColor: "#3b82f6",
						fillOpacity: 0.25,
						interactive: false,
					}}
				/>
			</MapContainer>
		</div>
	);
}

function MapClickHandler({
	disabled,
	onSelect,
}: {
	disabled: boolean;
	onSelect: (coords: [number, number]) => void;
}) {
	useMapEvents({
		click(event) {
			if (disabled) return;
			const coords: [number, number] = [event.latlng.lat, event.latlng.lng];
			if (!isPointInPoland(coords)) return;
			onSelect(coords);
		},
	});
	return null;
}

export default function PolandMap({
	initialCities,
	initialGameId,
	initialError = null,
	playerName,
	tileUrl = fallbackTileUrl,
}: {
	initialCities: PublicTargetCity[];
	initialGameId: string | null;
	initialError?: string | null;
	playerName: string;
	tileUrl?: string;
}) {
	const [cities, setCities] = useState<PublicTargetCity[]>(initialCities);
	const [gameError, setGameError] = useState<string | null>(initialError);
	const [gameId, setGameId] = useState<string | null>(initialGameId);
	const [mapViewBounds, setMapViewBounds] =
		useState<GeographicBounds | null>(null);
	const [currentRound, setCurrentRound] = useState(0);
	const [markerPosition, setMarkerPosition] = useState<[number, number] | null>(
		null,
	);
	const [isLocked, setIsLocked] = useState(false);
	const [roundHistory, setRoundHistory] = useState<RoundSummary[]>([]);
	const [showSummary, setShowSummary] = useState(false);
	const [isStartingNewGame, setIsStartingNewGame] = useState(false);
	const [isSavingGame, setIsSavingGame] = useState(false);
	const [isSubmittingGuess, setIsSubmittingGuess] = useState(false);
	const [isLoadingNextRound, setIsLoadingNextRound] = useState(false);
	const summaryDialogRef = useRef<HTMLDialogElement>(null);
	const isStartingNewGameRef = useRef(false);

	useEffect(() => {
		const dialog = summaryDialogRef.current;
		if (!dialog) return;

		if (showSummary && !dialog.open) {
			dialog.showModal();
		} else if (!showSummary && dialog.open) {
			dialog.close();
		}
	}, [showSummary]);

	const totalRounds = ROUNDS_PER_GAME;
	const targetCity = cities[currentRound] ?? null;
	const canConfirm =
		markerPosition !== null &&
		!isLocked &&
		targetCity !== null &&
		gameId !== null &&
		!isStartingNewGame &&
		!isSubmittingGuess;
	const isLastRound = currentRound >= totalRounds - 1;
	const totalScore = roundHistory.reduce((sum, entry) => sum + entry.score, 0);
	const currentResult = isLocked
		? (roundHistory.find(entry => entry.round === currentRound + 1) ?? null)
		: null;
	const targetCoords: [number, number] | null = currentResult
		? [currentResult.lat, currentResult.lng]
		: null;

	async function handleConfirm() {
		if (!canConfirm || !markerPosition || !targetCity || !gameId) return;

		setIsSubmittingGuess(true);
		setGameError(null);
		try {
			const response = await fetch("/api/guess", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					gameId,
					roundIndex: currentRound,
					cityId: targetCity.id,
					lat: markerPosition[0],
					lng: markerPosition[1],
				}),
			});
			const payload = (await response.json()) as GuessResponse & {
				error?: string;
			};
			if (!response.ok) {
				setGameError(payload.error ?? "Nie udało się sprawdzić strzału.");
				return;
			}

			setIsLocked(true);
			setRoundHistory(prev => [
				...prev,
				{
					round: currentRound + 1,
					city: payload.city,
					distanceKm: payload.distanceKm,
					score: payload.score,
					lat: payload.lat,
					lng: payload.lng,
				},
			]);
		} catch (error) {
			setGameError(
				error instanceof Error
					? error.message
					: "Błąd podczas sprawdzania strzału.",
			);
		} finally {
			setIsSubmittingGuess(false);
		}
	}

	async function handleNextOrSummary() {
		if (!isLocked || isLoadingNextRound || isSavingGame) return;

		if (isLastRound) {
			if (!gameId) {
				setGameError("Brak identyfikatora gry. Rozpocznij nową grę.");
				return;
			}

			setIsSavingGame(true);
			setGameError(null);
			try {
				const response = await fetch("/api/game/complete", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ gameId, username: playerName }),
				});
				const payload = (await response.json()) as { error?: string };
				if (!response.ok) {
					setGameError(payload.error ?? "Nie udało się zapisać wyniku gry.");
					return;
				}
				setShowSummary(true);
			} catch (error) {
				setGameError(
					error instanceof Error
						? error.message
						: "Błąd podczas zapisywania wyniku gry.",
				);
			} finally {
				setIsSavingGame(false);
			}
			return;
		}

		if (!gameId) {
			setGameError("Brak identyfikatora gry. Rozpocznij nową grę.");
			return;
		}

		setIsLoadingNextRound(true);
		setGameError(null);
		try {
			const nextRoundIndex = currentRound + 1;
			const response = await fetch("/api/game/round", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ gameId, roundIndex: nextRoundIndex }),
			});
			const payload = (await response.json()) as {
				city?: PublicTargetCity;
				error?: string;
			};
			const nextCity = payload.city;
			if (
				!response.ok ||
				!nextCity ||
				typeof nextCity !== "object" ||
				typeof nextCity.id !== "string" ||
				typeof nextCity.city !== "string"
			) {
				setGameError(payload.error ?? "Nie udało się wylosować kolejnego miasta.");
				return;
			}

			setCities(prev => [...prev.slice(0, nextRoundIndex), nextCity]);
			setCurrentRound(nextRoundIndex);
			setMarkerPosition(null);
			setIsLocked(false);
		} catch (error) {
			setGameError(
				error instanceof Error
					? error.message
					: "Błąd podczas losowania kolejnego miasta.",
			);
		} finally {
			setIsLoadingNextRound(false);
		}
	}

	const handleNewGame = useCallback(async () => {
		if (isStartingNewGameRef.current) return;

		isStartingNewGameRef.current = true;
		setIsStartingNewGame(true);
		setGameError(null);

		try {
			const response = await fetch("/api/game", { method: "POST" });
			const payload = (await response.json()) as {
				gameId?: string;
				cities?: PublicTargetCity[];
				error?: string;
			};

			if (
				!response.ok ||
				!payload.gameId ||
				!Array.isArray(payload.cities) ||
				payload.cities.length === 0
			) {
				setGameError(payload.error ?? "Nie udało się rozpocząć nowej gry.");
				return;
			}

			setCities(payload.cities);
			setGameId(payload.gameId ?? null);
			setCurrentRound(0);
			setMarkerPosition(null);
			setIsLocked(false);
			setRoundHistory([]);
			setShowSummary(false);
			setIsLoadingNextRound(false);
		} catch (error) {
			setGameError(
				error instanceof Error
					? error.message
					: "Błąd podczas losowania nowej gry.",
			);
		} finally {
			isStartingNewGameRef.current = false;
			setIsStartingNewGame(false);
		}
	}, []);

	useEffect(() => {
		if (!initialGameId && !initialError) {
			void Promise.resolve().then(handleNewGame);
		}
	}, [handleNewGame, initialError, initialGameId]);

	return (
		<main className="relative h-screen w-full">
			<MapContainer
				bounds={polandBounds}
				maxBounds={polandBounds}
				maxBoundsViscosity={1}
				zoomControl={false}
				scrollWheelZoom={true}
				className="h-full w-full">
				<TileLayer url={tileUrl} />
				<MapZoomBounds />
				<MapRoundReset resetToken={`${gameId}-${currentRound}`} />
				<MapViewportTracker onChange={setMapViewBounds} />
				<Polygon
					positions={outsidePoland}
					pathOptions={{
						color: "#fff",
						fillColor: "#fff",
						fillOpacity: 1,
						fillRule: "evenodd",
						interactive: false,
						weight: 0,
					}}
				/>
				<MapClickHandler
					disabled={
						isLocked ||
						targetCity === null ||
						isStartingNewGame ||
						isLoadingNextRound
					}
					onSelect={setMarkerPosition}
				/>
				{isLocked && markerPosition && targetCoords && (
					<Polyline
						positions={[markerPosition, targetCoords]}
						pathOptions={{
							color: "#475569",
							weight: 2,
							dashArray: "6 6",
							interactive: false,
						}}
					/>
				)}
				{markerPosition && (
					<CircleMarker
						center={markerPosition}
						radius={8}
						pathOptions={{
							color: "#1d4ed8",
							fillColor: "#3b82f6",
							fillOpacity: 0.8,
							interactive: false,
						}}
					/>
				)}
				{isLocked && targetCity && targetCoords && (
					<CircleMarker
						center={targetCoords}
						radius={8}
						pathOptions={{
							color: "#047857",
							fillColor: "#10b981",
							fillOpacity: 0.95,
							interactive: false,
						}}>
						<Tooltip permanent direction="top" offset={[0, -8]}>
							{targetCity.city}
						</Tooltip>
					</CircleMarker>
				)}
			</MapContainer>
			{mapViewBounds && (
				<MapOverview viewBounds={mapViewBounds} tileUrl={tileUrl} />
			)}

			<header className="fixed top-4 right-4 left-4 z-[1000] flex flex-nowrap items-center justify-between gap-1 rounded-xl border border-slate-300 bg-white/95 px-2 py-2 text-[10px] text-slate-900 shadow-md backdrop-blur-xs sm:left-1/2 sm:right-auto sm:gap-3 sm:px-4 sm:text-sm sm:-translate-x-1/2">
				<p className="shrink-0 whitespace-nowrap font-semibold text-slate-800">
					Runda {Math.min(currentRound + 1, totalRounds)} / {totalRounds}
				</p>
				{playerName && (
					<p className="min-w-0 flex-1 truncate whitespace-nowrap text-slate-600">
						Gracz: <span className="font-semibold text-slate-800">{playerName}</span>
					</p>
				)}
				<p className="shrink-0 whitespace-nowrap text-slate-700">
					Suma:{" "}
					<span className="font-bold text-emerald-700">{totalScore} pkt</span>
				</p>
				<button
					type="button"
					disabled={
						isStartingNewGame ||
						isSavingGame ||
						(!gameId && !gameError)
					}
					onClick={handleNewGame}
					className={`min-h-8 shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:min-h-9 sm:px-3.5 sm:py-1.5 sm:text-xs ${
						isStartingNewGame || isSavingGame
							? "cursor-wait border border-slate-300 bg-slate-100 text-slate-600"
							: "cursor-pointer bg-slate-900 text-white hover:bg-slate-800"
					}`}>
					{isStartingNewGame
						? "Losowanie..."
						: isSavingGame
							? "Zapisywanie..."
							: "Nowa gra"}
				</button>
			</header>

			{targetCity && !isLocked && (
				<p
					aria-live="polite"
					className="fixed right-4 bottom-20 left-4 z-[1000] truncate text-center text-3xl font-black tracking-tight text-slate-950 [text-shadow:0_1px_5px_white] sm:right-auto sm:bottom-8 sm:left-1/2 sm:max-w-[calc(100vw-8rem)] sm:-translate-x-1/2 sm:text-4xl">
					{targetCity.city}
				</p>
			)}

			{gameError && (
				<p
					role="alert"
					className="fixed top-20 right-4 z-[1000] max-w-xs rounded-lg border border-red-200 bg-white/95 p-3 text-xs text-red-700 shadow-md backdrop-blur-xs lg:top-4">
					{gameError}
				</p>
			)}

			<div
				aria-live="polite"
				className="pointer-events-none fixed bottom-22 right-4 left-4 z-[1000] sm:bottom-8 sm:left-1/2 sm:right-auto sm:-translate-x-1/2">
				{currentResult && targetCity && (
					<section
						aria-label="Wynik rundy"
						className="pointer-events-auto rounded-xl border border-slate-300 bg-white/95 px-5 py-3 text-center text-slate-900 shadow-lg backdrop-blur-xs">
						<p className="text-xs font-medium text-slate-600">
							Cel:{" "}
							<span className="font-semibold text-slate-900">
								{targetCity.city}
							</span>
						</p>
						<div className="mt-1 flex items-baseline justify-center gap-4">
							<p className="text-sm text-slate-700">
								Odległość:{" "}
								<span className="font-semibold text-slate-900">
									{formatDistance(currentResult.distanceKm)}
								</span>
							</p>
							<p className="text-sm text-slate-700">
								Wynik:{" "}
								<span className="text-base font-bold text-emerald-700">
									{currentResult.score} / 5000 pkt
								</span>
							</p>
						</div>
					</section>
				)}
			</div>

			{!isLocked ? (
				<button
					type="button"
					aria-disabled={!canConfirm}
					onClick={handleConfirm}
					className={`absolute bottom-8 right-4 left-4 z-[1000] flex min-h-11 w-auto items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:right-5 sm:left-auto sm:w-60 ${
						canConfirm
							? "cursor-pointer bg-emerald-700 text-white hover:bg-emerald-800"
							: "cursor-not-allowed border border-slate-300 bg-slate-100 text-slate-600"
					}`}>
					{isSubmittingGuess ? "Sprawdzanie..." : "Zatwierdź"}
				</button>
			) : (
				<button
					type="button"
					disabled={isLoadingNextRound || isSavingGame}
					onClick={handleNextOrSummary}
					className="absolute bottom-8 right-4 left-4 z-[1000] flex min-h-11 w-auto cursor-pointer items-center justify-center rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-wait disabled:bg-slate-600 sm:right-5 sm:left-auto sm:w-60">
					{isSavingGame
						? "Zapisywanie..."
						: isLoadingNextRound
							? "Losowanie miasta..."
						: isLastRound
							? "Podsumowanie"
							: "Następna runda"}
				</button>
			)}

			<dialog
				ref={summaryDialogRef}
				aria-labelledby="game-summary-title"
				onClose={() => setShowSummary(false)}
				className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
				<h2
					id="game-summary-title"
					className="text-lg font-bold text-slate-900">
					Koniec gry — podsumowanie
				</h2>
				<p className="mt-1 text-sm text-slate-700">
					Łączny wynik:{" "}
					<span className="text-base font-bold text-emerald-700">
						{totalScore} / {totalRounds * 5000} pkt
					</span>
				</p>

				<table className="mt-4 w-full border-collapse text-left text-sm">
					<caption className="sr-only">Wyniki wszystkich rund</caption>
					<thead>
						<tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
							<th scope="col" className="py-2 pr-2">
								Runda
							</th>
							<th scope="col" className="py-2 pr-2">
								Miasto
							</th>
							<th scope="col" className="py-2 pr-2 text-right">
								Odległość
							</th>
							<th scope="col" className="py-2 text-right">
								Punkty
							</th>
						</tr>
					</thead>
					<tbody>
						{roundHistory.map(entry => (
							<tr
								key={entry.round}
								className="border-b border-slate-100 last:border-b-0">
								<td className="py-2 pr-2 text-slate-600">{entry.round}</td>
								<td className="py-2 pr-2 font-medium text-slate-900">
									{entry.city}
								</td>
								<td className="py-2 pr-2 text-right text-slate-700">
									{formatDistance(entry.distanceKm)}
								</td>
								<td className="py-2 text-right font-semibold text-emerald-700">
									{entry.score} pkt
								</td>
							</tr>
						))}
					</tbody>
				</table>

				<div className="mt-6 flex justify-end gap-3">
					<button
						type="button"
						onClick={() => setShowSummary(false)}
						className="min-h-11 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
						Zamknij
					</button>
					<button
						type="button"
						aria-disabled={isStartingNewGame}
						onClick={handleNewGame}
						className={`min-h-11 rounded-lg px-5 py-2 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
							isStartingNewGame
								? "cursor-wait bg-emerald-600"
								: "cursor-pointer bg-emerald-700 hover:bg-emerald-800"
						}`}>
						{isStartingNewGame ? "Losowanie..." : "Nowa gra"}
					</button>
				</div>
			</dialog>
		</main>
	);
}
