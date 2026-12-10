import {
	type GuessResponse,
	type PublicTargetCity,
	type TargetCity,
	ROUNDS_PER_GAME,
} from "@/lib/game-types";
import { fetchNextUniqueCity } from "@/lib/random-cities";

type ServerTargetCity = Omit<TargetCity, "id"> & { id: string };
type AddCityResult =
	| { ok: true; city: PublicTargetCity }
	| { ok: false; error: string; status: number };
type CompletedRound = { cityName: string; points: number };
type ServerGame = {
	id: string;
	cities: ServerTargetCity[];
	currentRoundIndex: number;
	completedRounds: Set<number>;
	roundResults: Map<number, CompletedRound>;
	databaseGameId?: string | number;
	isSaved: boolean;
	pendingNextCity?: {
		roundIndex: number;
		promise: Promise<AddCityResult>;
	};
};

const globalGameStore = globalThis as typeof globalThis & {
	__geoguesserGames?: Map<string, ServerGame>;
};
const games =
	globalGameStore.__geoguesserGames ??
	(globalGameStore.__geoguesserGames = new Map<string, ServerGame>());

export function haversineKm(
	lat1: number,
	lng1: number,
	lat2: number,
	lng2: number,
): number {
	const R = 6371;
	const toRad = (degrees: number) => (degrees * Math.PI) / 180;
	const dLat = toRad(lat2 - lat1);
	const dLng = toRad(lng2 - lng1);
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(lat1)) *
			Math.cos(toRad(lat2)) *
			Math.sin(dLng / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(a));
}

export function calculateScore(distanceKm: number): number {
	return Math.round(5000 * Math.exp(-distanceKm / 150));
}

export const calcScore = calculateScore;

function normalizeCityId(city: TargetCity, index: number): ServerTargetCity {
	return {
		...city,
		id: city.id ?? `city-${index}-${encodeURIComponent(city.city)}`,
	};
}

export function createServerGame(cities: TargetCity[]) {
	const gameId =
		typeof crypto.randomUUID === "function"
			? crypto.randomUUID()
			: `${Date.now()}-${Math.random().toString(36).slice(2)}`;
	const normalizedCities = cities.map(normalizeCityId);
	games.set(gameId, {
		id: gameId,
		cities: normalizedCities,
		currentRoundIndex: 0,
		completedRounds: new Set(),
		roundResults: new Map(),
		isSaved: false,
	});

	return {
		gameId,
		cities: normalizedCities.map(({ id, city }) => ({ id, city })),
	};
}

export function getPublicCities(gameId: string): PublicTargetCity[] | null {
	const game = games.get(gameId);
	if (!game) return null;
	return game.cities.map(({ id, city }) => ({ id, city }));
}

export function getCompletedGameForPersistence(gameId: string):
	| {
			ok: true;
			game: {
				totalPoints: number;
				rounds: CompletedRound[];
				databaseGameId?: string | number;
				isSaved: boolean;
			};
	  }
	| { ok: false; error: string; status: number } {
	const game = games.get(gameId);
	if (!game) {
		return { ok: false, error: "Nieznana lub wygasła gra.", status: 404 };
	}
	if (game.completedRounds.size !== ROUNDS_PER_GAME) {
		return {
			ok: false,
			error: "Nie można zapisać gry przed ukończeniem wszystkich rund.",
			status: 409,
		};
	}

	const rounds: CompletedRound[] = [];
	for (let roundIndex = 0; roundIndex < ROUNDS_PER_GAME; roundIndex += 1) {
		const city = game.cities[roundIndex];
		const result = game.roundResults.get(roundIndex);
		if (!city || !result) {
			return {
				ok: false,
				error: "Brakuje wyniku jednej z rund.",
				status: 409,
			};
		}
		rounds.push(result);
	}

	return {
		ok: true,
		game: {
			totalPoints: rounds.reduce((sum, round) => sum + round.points, 0),
			rounds,
			databaseGameId: game.databaseGameId,
			isSaved: game.isSaved,
		},
	};
}

export function setDatabaseGameId(
	gameId: string,
	databaseGameId: string | number,
): boolean {
	const game = games.get(gameId);
	if (!game || game.databaseGameId !== undefined) return false;
	game.databaseGameId = databaseGameId;
	return true;
}

export function markGameAsSaved(gameId: string): boolean {
	const game = games.get(gameId);
	if (!game || game.databaseGameId === undefined) return false;
	game.isSaved = true;
	return true;
}

export async function appendNextGameCity(
	gameId: string,
	roundIndex: number,
): Promise<AddCityResult> {
	const game = games.get(gameId);
	if (!game) {
		return { ok: false, error: "Nieznana lub wygasła gra.", status: 404 };
	}
	if (
		!Number.isInteger(roundIndex) ||
		roundIndex < 1 ||
		roundIndex >= ROUNDS_PER_GAME
	) {
		return { ok: false, error: "Nieprawidłowy numer rundy.", status: 400 };
	}
	if (roundIndex < game.currentRoundIndex) {
		return { ok: false, error: "Ta runda została już zakończona.", status: 409 };
	}
	if (roundIndex === game.currentRoundIndex) {
		const city = game.cities[roundIndex];
		if (!city) {
			return { ok: false, error: "Brak miasta dla wskazanej rundy.", status: 404 };
		}
		return { ok: true, city: { id: city.id, city: city.city } };
	}
	if (roundIndex !== game.currentRoundIndex + 1) {
		return { ok: false, error: "Nie można pominąć rundy.", status: 409 };
	}
	if (!game.completedRounds.has(game.currentRoundIndex)) {
		return {
			ok: false,
			error: "Najpierw zatwierdź strzał w bieżącej rundzie.",
			status: 409,
		};
	}
	if (game.pendingNextCity) {
		if (game.pendingNextCity.roundIndex !== roundIndex) {
			return { ok: false, error: "Trwa losowanie kolejnej rundy.", status: 409 };
		}
		return game.pendingNextCity.promise;
	}

	const promise: Promise<AddCityResult> = (async () => {
		const result = await fetchNextUniqueCity(game.cities);
		if (!result.ok) {
			return { ok: false, error: result.error, status: 502 };
		}

		const city = normalizeCityId(result.city, roundIndex);
		game.cities.push(city);
		game.currentRoundIndex = roundIndex;
		return { ok: true, city: { id: city.id, city: city.city } };
	})();
	game.pendingNextCity = { roundIndex, promise };

	try {
		return await promise;
	} finally {
		if (game.pendingNextCity?.promise === promise) {
			game.pendingNextCity = undefined;
		}
	}
}

export type SubmitGuessInput = {
	gameId: string;
	roundIndex: number;
	cityId: string;
	lat: number;
	lng: number;
};

export function submitGuess(input: SubmitGuessInput):
	| { ok: true; result: GuessResponse }
	| { ok: false; error: string; status: number } {
	const game = games.get(input.gameId);
	if (!game) {
		return { ok: false, error: "Nieznana lub wygasła gra.", status: 404 };
	}
	if (!Number.isInteger(input.roundIndex) || input.roundIndex < 0) {
		return { ok: false, error: "Nieprawidłowy numer rundy.", status: 400 };
	}
	if (input.roundIndex !== game.currentRoundIndex) {
		return {
			ok: false,
			error: "Nie można strzelić poza bieżącą rundą.",
			status: 409,
		};
	}
	if (game.completedRounds.has(input.roundIndex)) {
		return {
			ok: false,
			error: "Strzał w tej rundzie został już zatwierdzony.",
			status: 409,
		};
	}
	if (
		!Number.isFinite(input.lat) ||
		!Number.isFinite(input.lng) ||
		input.lat < -90 ||
		input.lat > 90 ||
		input.lng < -180 ||
		input.lng > 180
	) {
		return { ok: false, error: "Nieprawidłowe współrzędne strzału.", status: 400 };
	}

	const target = game.cities[input.roundIndex];
	if (!target || target.id !== input.cityId) {
		return { ok: false, error: "Strzał dotyczy niewłaściwego miasta.", status: 400 };
	}

	const distanceKm = haversineKm(input.lat, input.lng, target.lat, target.lng);
	const score = calculateScore(distanceKm);
	game.completedRounds.add(input.roundIndex);
	game.roundResults.set(input.roundIndex, {
		cityName: target.city,
		points: score,
	});

	return {
		ok: true,
		result: {
			city: target.city,
			lat: target.lat,
			lng: target.lng,
			distanceKm,
			score,
		},
	};
}