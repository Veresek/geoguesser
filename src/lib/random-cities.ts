import { ROUNDS_PER_GAME, type TargetCity } from "@/lib/game-types";

export { ROUNDS_PER_GAME, type TargetCity };

type RandomCitySource =
	| { ok: true; endpoint: string; headers: HeadersInit }
	| { ok: false; error: string };

function extractTargetCities(data: unknown): TargetCity[] {
	const records = Array.isArray(data) ? data : [data];
	return records.flatMap(record => {
		if (!record || typeof record !== "object") return [];

		const obj = record as Record<string, unknown>;
		const lat = Number(obj.lat);
		const lng = Number(obj.lng);
		const city = typeof obj.city === "string" ? obj.city.trim() : null;

		if (!city || !Number.isFinite(lat) || !Number.isFinite(lng)) {
			return [];
		}

		return [{
			id: typeof obj.id === "string" ? obj.id : undefined,
			city,
			lat,
			lng,
			adminName: typeof obj.admin_name === "string" ? obj.admin_name : null,
		}];
	});
}

async function fetchSingleRandomCity(
	endpoint: string,
	headers: HeadersInit,
): Promise<
	{ ok: true; cities: TargetCity[] } | { ok: false; error: string }
> {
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
			ok: false,
			error: `HTTP ${response.status}: ${text}`,
		};
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return {
			ok: false,
			error: "Nieprawidłowa odpowiedź JSON z bazy",
		};
	}

	const cities = extractTargetCities(parsed);
	if (cities.length === 0) {
		return {
			ok: false,
			error: "Brak wymaganych pól (city, lat, lng) w odpowiedzi z bazy",
		};
	}

	return { ok: true, cities };
}

function getRandomCitySource(): RandomCitySource {
	const endpoint = process.env.GET_RANDOM_COUNTRY;
	if (!endpoint) {
		return { ok: false, error: "Brak GET_RANDOM_COUNTRY w .env.local" };
	}

	const apiKey =
		process.env.SUPABASE_API_KEY ??
		process.env.NEXT_PUBLIC_SUPABASE_API_KEY ??
		process.env.SUPABASE_ANON_KEY;
	const headers: HeadersInit = apiKey
		? {
				apikey: apiKey,
				...(apiKey.startsWith("eyJ")
					? { Authorization: `Bearer ${apiKey}` }
					: {}),
			}
		: {};

	return { ok: true, endpoint, headers };
}

export async function fetchRandomGameCities(
	count: number = ROUNDS_PER_GAME,
): Promise<
	{ ok: true; cities: TargetCity[] } | { ok: false; error: string }
> {
	const source = getRandomCitySource();
	if (!source.ok) return source;

	const uniqueCities: TargetCity[] = [];
	const seenIds = new Set<string>();
	const seenNames = new Set<string>();
	let attempts = 0;
	const maxAttempts = count * 4;
	let lastError: string | null = null;

	try {
		while (uniqueCities.length < count && attempts < maxAttempts) {
			const batchSize = Math.min(
				count - uniqueCities.length,
				maxAttempts - attempts,
			);
			attempts += batchSize;

			const results = await Promise.all(
				Array.from({ length: batchSize }, () =>
					fetchSingleRandomCity(source.endpoint, source.headers),
				),
			);

			for (const result of results) {
				if (!result.ok) {
					lastError ??= result.error;
					continue;
				}

				for (const city of result.cities) {
					const nameKey = city.city.toLowerCase();
					if (city.id && seenIds.has(city.id)) continue;
					if (seenNames.has(nameKey)) continue;

					if (city.id) seenIds.add(city.id);
					seenNames.add(nameKey);
					uniqueCities.push(city);

					if (uniqueCities.length === count) break;
				}
				if (uniqueCities.length === count) break;
			}
		}

		if (uniqueCities.length === 0) {
			return {
				ok: false,
				error: lastError ?? "Nie udało się wylosować żadnego miasta.",
			};
		}

		return { ok: true, cities: uniqueCities };
	} catch (error) {
		return {
			ok: false,
			error: error instanceof Error ? error.message : "Błąd pobierania danych",
		};
	}
}

export async function fetchNextUniqueCity(
	existingCities: TargetCity[],
): Promise<{ ok: true; city: TargetCity } | { ok: false; error: string }> {
	const source = getRandomCitySource();
	if (!source.ok) return source;

	const seenIds = new Set(
		existingCities.flatMap(city => (city.id ? [city.id] : [])),
	);
	const seenNames = new Set(existingCities.map(city => city.city.toLowerCase()));
	const maxAttempts = ROUNDS_PER_GAME * 4;
	const batchSize = 4;
	let lastError: string | null = null;

	try {
		for (let attempts = 0; attempts < maxAttempts; attempts += batchSize) {
			const results = await Promise.all(
				Array.from(
					{ length: Math.min(batchSize, maxAttempts - attempts) },
					() => fetchSingleRandomCity(source.endpoint, source.headers),
				),
			);

			for (const result of results) {
				if (!result.ok) {
					lastError ??= result.error;
					continue;
				}

				for (const city of result.cities) {
					if (city.id && seenIds.has(city.id)) continue;
					if (seenNames.has(city.city.toLowerCase())) continue;
					return { ok: true, city };
				}
			}
		}

		return {
			ok: false,
			error:
				lastError ??
				"Nie udało się wylosować kolejnego unikalnego miasta. Spróbuj ponownie.",
		};
	} catch (error) {
		return {
			ok: false,
			error: error instanceof Error ? error.message : "Błąd pobierania danych",
		};
	}
}
