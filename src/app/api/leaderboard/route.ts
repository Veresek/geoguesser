import { connection, NextResponse } from "next/server";
import {
	getSupabaseRestConfig,
	getSupabaseRestHeaders,
} from "@/lib/supabase-rest";

type DatabaseGame = {
	id: string | number;
	username: string;
	points: number;
	is_finished: true;
};

type DatabaseRound = {
	game_id: string | number;
	city_name: string;
	points: number;
};

type DatabaseRowsResult =
	| { ok: true; rows: unknown[] }
	| { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isDatabaseGame(value: unknown): value is DatabaseGame {
	return (
		isRecord(value) &&
		(typeof value.id === "string" || typeof value.id === "number") &&
		(typeof value.id !== "number" || Number.isFinite(value.id)) &&
		typeof value.username === "string" &&
		typeof value.points === "number" &&
		Number.isFinite(value.points) &&
		value.is_finished === true
	);
}

function isDatabaseRound(value: unknown): value is DatabaseRound {
	return (
		isRecord(value) &&
		(typeof value.game_id === "string" || typeof value.game_id === "number") &&
		typeof value.city_name === "string" &&
		typeof value.points === "number" &&
		Number.isFinite(value.points)
	);
}

function formatInFilterValue(value: string | number): string {
	if (typeof value === "number") return String(value);
	return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function fetchDatabaseRows(
	url: URL,
	apiKey: string,
	table: "games" | "rounds",
): Promise<DatabaseRowsResult> {
	const response = await fetch(url, {
		cache: "no-store",
		headers: getSupabaseRestHeaders(apiKey),
	}).catch(error => {
		console.error(
			`Leaderboard ${table} request failed:`,
			error instanceof Error ? error.message : "Unknown network error.",
		);
		return null;
	});

	if (!response) {
		return { ok: false, error: "Nie udało się połączyć z bazą danych." };
	}

	if (!response.ok) {
		if (response.status === 403) {
			const errorBody: unknown = await response.json().catch(() => null);
			if (isRecord(errorBody) && errorBody.code === "42501") {
				console.error(
					`Leaderboard ${table} query failed: permission denied for table ${table}.`,
				);
				return {
					ok: false,
					error:
						"Brak uprawnień SELECT w Supabase. Wykonaj: GRANT SELECT ON TABLE public.games, public.rounds TO service_role;",
				};
			}
		}

		console.error(
			`Leaderboard ${table} query failed with status ${response.status}.`,
		);
		return {
			ok: false,
			error: `Nie udało się pobrać danych z tabeli ${table} (HTTP ${response.status}).`,
		};
	}

	let data: unknown;
	try {
		data = await response.json();
	} catch {
		console.error(`Leaderboard ${table} query returned invalid JSON.`);
		return {
			ok: false,
			error: "Baza danych zwróciła nieprawidłowe dane rankingu.",
		};
	}

	if (!Array.isArray(data)) {
		console.error(`Leaderboard ${table} query returned a non-array response.`);
		return {
			ok: false,
			error: "Baza danych zwróciła nieprawidłowe dane rankingu.",
		};
	}

	return { ok: true, rows: data };
}

export async function GET() {
	await connection();

	const config = getSupabaseRestConfig();
	if (!config.ok) {
		return NextResponse.json(
			{ error: config.error },
			{ status: 500 },
		);
	}
	const { apiKey, origin: supabaseOrigin } = config;

	const gamesUrl = new URL("/rest/v1/games", supabaseOrigin);
	gamesUrl.searchParams.set("select", "id,username,points,is_finished");
	gamesUrl.searchParams.set("is_finished", "eq.true");
	gamesUrl.searchParams.set("order", "points.desc");
	gamesUrl.searchParams.set("limit", "20");

	const gamesResult = await fetchDatabaseRows(gamesUrl, apiKey, "games");
	if (!gamesResult.ok) {
		return NextResponse.json(
			{ error: gamesResult.error },
			{ status: 502 },
		);
	}
	if (!gamesResult.rows.every(isDatabaseGame)) {
		console.error("Leaderboard games query returned an unexpected data shape.");
		return NextResponse.json(
			{ error: "Baza danych zwróciła nieprawidłowe dane rankingu." },
			{ status: 502 },
		);
	}

	const games = gamesResult.rows;
	if (games.length === 0) {
		return NextResponse.json(
			{ games: [] },
			{ headers: { "Cache-Control": "no-store" } },
		);
	}

	const roundsUrl = new URL("/rest/v1/rounds", supabaseOrigin);
	roundsUrl.searchParams.set("select", "game_id,points,city_name");
	roundsUrl.searchParams.set(
		"game_id",
		`in.(${games.map(game => formatInFilterValue(game.id)).join(",")})`,
	);
	roundsUrl.searchParams.set("order", "id.asc");

	const roundsResult = await fetchDatabaseRows(roundsUrl, apiKey, "rounds");
	if (!roundsResult.ok) {
		return NextResponse.json(
			{ error: roundsResult.error },
			{ status: 502 },
		);
	}
	if (!roundsResult.rows.every(isDatabaseRound)) {
		console.error("Leaderboard rounds query returned an unexpected data shape.");
		return NextResponse.json(
			{ error: "Baza danych zwróciła nieprawidłowe dane rund." },
			{ status: 502 },
		);
	}

	const roundsByGameId = new Map<string, DatabaseRound[]>();
	for (const round of roundsResult.rows) {
		const key = String(round.game_id);
		const rounds = roundsByGameId.get(key) ?? [];
		rounds.push(round);
		roundsByGameId.set(key, rounds);
	}

	return NextResponse.json(
		{
			games: games.map(game => ({
				id: String(game.id),
				username: game.username,
				points: game.points,
				rounds: (roundsByGameId.get(String(game.id)) ?? []).map(round => ({
					cityName: round.city_name,
					points: round.points,
				})),
			})),
		},
		{ headers: { "Cache-Control": "no-store" } },
	);
}
