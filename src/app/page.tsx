"use client";

import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import polandOutline from "@/data/poland-outline.json";

const MapContainer = dynamic(
	() =>
		import("react-leaflet/MapContainer").then(module => module.MapContainer),
	{ ssr: false },
);

const TileLayer = dynamic(
	() => import("react-leaflet/TileLayer").then(module => module.TileLayer),
	{ ssr: false },
);

const CircleMarker = dynamic(
	() =>
		import("react-leaflet/CircleMarker").then(module => module.CircleMarker),
	{ ssr: false },
);

const Polygon = dynamic(
	() => import("react-leaflet/Polygon").then(module => module.Polygon),
	{ ssr: false },
);

const Popup = dynamic(
	() => import("react-leaflet/Popup").then(module => module.Popup),
	{ ssr: false },
);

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
	polandOutline as [number, number][],
];

export default function Home() {
	return (
		<MapContainer
			bounds={polandBounds}
			maxBounds={polandBounds}
			maxBoundsViscosity={1}
			scrollWheelZoom={false}
			style={{ height: "100vh", width: "100%" }}>
			<TileLayer
				attribution="&copy; OpenStreetMap contributors &copy; CARTO"
				url="https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png?key=cb1_5nfm_1_1433e20ffdf04159417d3db1"
			/>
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
			<CircleMarker center={[52.1, 19.4]} radius={8}>
				<Popup>
					A pretty CSS3 popup. <br /> Easily customizable.
				</Popup>
			</CircleMarker>
		</MapContainer>
	);
}
