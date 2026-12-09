"use client";

import { useEffect, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapContainer } from "react-leaflet/MapContainer";
import { TileLayer } from "react-leaflet/TileLayer";
import { Polygon } from "react-leaflet/Polygon";
import { CircleMarker } from "react-leaflet/CircleMarker";
import { Polyline } from "react-leaflet/Polyline";
import { Tooltip } from "react-leaflet/Tooltip";
import { useMap, useMapEvents } from "react-leaflet/hooks";
import polandOutline from "@/data/poland-outline.json";

export type TargetCity = {
	city: string;
	lat: number;
	lng: number;
};

const polandPolygon = polandOutline as [number, number][];

const polandBounds: [[number, number], [number, number]] = [
	[48.9, 13.9],
	[55.0, 24.3],
];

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

const tileUrl = `https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY}`;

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
	targetCity,
}: {
	targetCity: TargetCity | null;
}) {
	const [markerPosition, setMarkerPosition] = useState<[number, number] | null>(
		null,
	);
	const [isLocked, setIsLocked] = useState(false);

	const canConfirm = markerPosition !== null && !isLocked;
	const targetCoords: [number, number] | null = targetCity
		? [targetCity.lat, targetCity.lng]
		: null;

	function handleConfirm() {
		if (!canConfirm) return;
		setIsLocked(true);
	}

	return (
		<main className="relative h-screen w-full">
			<MapContainer
				bounds={polandBounds}
				maxBounds={polandBounds}
				maxBoundsViscosity={1}
				scrollWheelZoom={true}
				className="h-full w-full">
				<TileLayer url={tileUrl} />
				<MapZoomBounds />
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
					disabled={isLocked}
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

			<button
				type="button"
				aria-disabled={!canConfirm}
				onClick={handleConfirm}
				className={`absolute bottom-8 right-5 z-[1000] min-h-11 rounded-lg px-5 py-2.5 text-sm font-semibold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
					canConfirm
						? "cursor-pointer bg-emerald-700 text-white hover:bg-emerald-800"
						: "cursor-not-allowed border border-slate-300 bg-slate-100 text-slate-600"
				}`}>
				{isLocked ? "Zatwierdzono" : "Zatwierdź"}
			</button>
		</main>
	);
}
