"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { Marker } from "react-leaflet";
import { Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const MapContainer = dynamic(
	async () => {
		const leaflet = await import("leaflet");
		leaflet.default.Icon.Default.mergeOptions({
			iconUrl: "/leaflet/marker-icon.png",
			iconRetinaUrl: "/leaflet/marker-icon-2x.png",
			shadowUrl: "/leaflet/marker-shadow.png",
		});

		return (await import("react-leaflet/MapContainer")).MapContainer;
	},
	{ ssr: false },
);

const MapTilerLayer = dynamic(
	async () => {
		const [{ useMap }, { MaptilerLayer }] = await Promise.all([
			import("react-leaflet"),
			import("@maptiler/leaflet-maptilersdk"),
		]);

		return function MapTilerLayer() {
			const map = useMap();

			useEffect(() => {
				const layer = new MaptilerLayer({
					apiKey: process.env.NEXT_PUBLIC_MAPTILER_API_KEY!,
					style:
						"https://api.maptiler.com/maps/01a2360c-7041-732b-9891-9714191e64e2/style.json",
				}).addTo(map);

				return () => {
					map.removeLayer(layer);
				};
			}, [map]);

			return null;
		};
	},
	{ ssr: false },
);

export default function Home() {
	return (
		<MapContainer
			center={[49.2125578, 16.62662018]}
			zoom={14}
			scrollWheelZoom
			style={{ height: "100vh", width: "100%" }}>
			<MapTilerLayer />
			<Marker position={[49.2125578, 16.62662018]}>
				<Popup>
					A pretty CSS3 popup. <br /> Easily customizable.
				</Popup>
			</Marker>
		</MapContainer>
	);
}
