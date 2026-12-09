import { Suspense } from "react";
import { connection } from "next/server";
import PolandMapWrapper from "@/components/PolandMapWrapper";
import type { TargetCity } from "@/components/PolandMap";

function extractTargetCity(data: unknown): TargetCity | null {
	const record = Array.isArray(data) ? data[0] : data;
	if (!record || typeof record !== "object") return null;

	const obj = record as Record<string, unknown>;
	const lat = Number(obj.lat);
	const lng = Number(obj.lng);
	const city = typeof obj.city === "string" ? obj.city : null;

	if (!city || !Number.isFinite(lat) || !Number.isFinite(lng)) {
		return null;
	}

	return { city, lat, lng };
}

async function fetchRandomCity() {
	const endpoint = process.env.GET_RANDOM_COUNTRY;
	if (!endpoint) {
		return {
			ok: false as const,
			error: "Brak GET_RANDOM_COUNTRY w .env.local",
		};
	}

	const apiKey =
		process.env.SUPABASE_API_KEY ??
		process.env.SUPABASE_API_KEY ??
		process.env.SUPABASE_ANON_KEY;

	const headers: HeadersInit = apiKey
		? {
				apikey: apiKey,
				...(apiKey.startsWith("eyJ")
					? { Authorization: `Bearer ${apiKey}` }
					: {}),
			}
		: {};

	try {
		let response = await fetch(endpoint, {
			cache: "no-store",
			headers,
		});

		if (response.status === 405) {
			response = await fetch(endpoint, {
				method: "POST",
				cache: "no-store",
				headers: {
					...headers,
					"Content-Type": "application/json",
				},
				body: "{}",
			});
		}

		const text = await response.text();
		if (!response.ok) {
			return {
				ok: false as const,
				error: `HTTP ${response.status}: ${text}`,
			};
		}

		try {
			return { ok: true as const, data: JSON.parse(text) as unknown };
		} catch {
			return { ok: true as const, data: text };
		}
	} catch (error) {
		return {
			ok: false as const,
			error: error instanceof Error ? error.message : "Błąd pobierania danych",
		};
	}
}

async function RandomCityGame() {
	await connection();
	const result = await fetchRandomCity();
	const targetCity = result.ok ? extractTargetCity(result.data) : null;
	const cartoApiKey = process.env.CARTO_API_KEY;
	const tileUrl = cartoApiKey
		? `https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png?key=${cartoApiKey}`
		: "https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png";

	return (
		<>
			<PolandMapWrapper targetCity={targetCity} tileUrl={tileUrl} />
			<aside
				aria-label="Debug wylosowanego miasta"
				className="fixed top-4 right-4 z-[1000] max-w-sm rounded-lg border border-slate-300 bg-white/95 p-3 text-xs text-slate-900 shadow-md backdrop-blur-xs">
				<p className="mb-1 font-semibold text-slate-700">
					Debug (losowanie z serwera):
				</p>
				{result.ok ? (
					<pre className="max-h-48 overflow-auto font-mono text-[11px] whitespace-pre-wrap break-words text-slate-800">
						{typeof result.data === "string"
							? result.data
							: JSON.stringify(result.data, null, 2)}
					</pre>
				) : (
					<p className="font-mono text-[11px] break-words text-red-700">
						{result.error}
					</p>
				)}
			</aside>
		</>
	);
}

export default function Home() {
	return (
		<Suspense
			fallback={
				<div className="flex h-screen w-full items-center justify-center text-sm text-slate-600">
					Losowanie miasta...
				</div>
			}>
			<RandomCityGame />
		</Suspense>
	);
}
