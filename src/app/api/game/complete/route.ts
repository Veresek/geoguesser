import { NextResponse } from "next/server";
import {
	getCompletedGameForPersistence,
	markGameAsSaved,
	setDatabaseGameId,
} from "@/lib/game-server";
import {
	getSupabaseRestConfig,
	getSupabaseRestHeaders,
} from "@/lib/supabase-rest";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isDatabaseId(value: unknown): value is string | number {
	return (
		typeof value === "string" ||
		(typeof value === "number" && Number.isFinite(value))
	);
}

async function databaseError(response: Response, table: string) {
	const errorBody: unknown = await response.json().catch(() => null);
	if (
		response.status === 403 &&
		isRecord(errorBody) &&
		errorBody.code === "42501"
	) {
		if (
			typeof errorBody.message === "string" &&
			errorBody.message.includes("sequence")
		) {
			console.error("Game save failed: permission denied for an ID sequence.");
			return "Brak uprawnień do sekwencji ID. Wykonaj: GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;";
		}

		console.error(`Game save failed: permission denied for table ${table}.`);
		return "Brak uprawnień do zapisu w Supabase. Wykonaj: GRANT SELECT, INSERT, UPDATE ON TABLE public.games TO service_role; GRANT SELECT, INSERT ON TABLE public.rounds TO service_role;";
	}

	console.error(
		`Game save to ${table} failed with status ${response.status}.`,
	);
	return `Nie udało się zapisać danych w tabeli ${table} (HTTP ${response.status}).`;
}

export async function POST(request: Request) {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json(
			{ error: "Nieprawidłowa treść żądania." },
			{ status: 400 },
		);
	}

	if (!isRecord(body)) {
		return NextResponse.json(
			{ error: "Nieprawidłowa treść żądania." },
			{ status: 400 },
		);
	}

	const gameId = typeof body.gameId === "string" ? body.gameId : "";
	const username =
		typeof body.username === "string" ? body.username.trim().slice(0, 24) : "";
	if (!gameId || !username) {
		return NextResponse.json(
			{ error: "Brakuje identyfikatora gry lub nicku gracza." },
			{ status: 400 },
		);
	}

	const completed = getCompletedGameForPersistence(gameId);
	if (!completed.ok) {
		return NextResponse.json(
			{ error: completed.error },
			{ status: completed.status },
		);
	}
	if (completed.game.isSaved) {
		return NextResponse.json({ saved: true });
	}

	const config = getSupabaseRestConfig();
	if (!config.ok) {
		return NextResponse.json({ error: config.error }, { status: 500 });
	}

	let databaseGameId = completed.game.databaseGameId;
	if (databaseGameId === undefined) {
		const gamesUrl = new URL("/rest/v1/games", config.origin);
		gamesUrl.searchParams.set("select", "id");
		let gameResponse: Response;
		try {
			gameResponse = await fetch(gamesUrl, {
				method: "POST",
				cache: "no-store",
				headers: {
					...getSupabaseRestHeaders(config.apiKey),
					"Content-Type": "application/json",
					Prefer: "return=representation",
				},
				body: JSON.stringify({
					username,
					points: completed.game.totalPoints,
					is_finished: false,
				}),
			});
		} catch (error) {
			console.error(
				"Game insert request failed:",
				error instanceof Error ? error.message : "Unknown network error.",
			);
			return NextResponse.json(
				{ error: "Nie udało się połączyć z bazą danych." },
				{ status: 502 },
			);
		}

		if (!gameResponse.ok) {
			return NextResponse.json(
				{ error: await databaseError(gameResponse, "games") },
				{ status: 502 },
			);
		}

		let insertedGames: unknown;
		try {
			insertedGames = await gameResponse.json();
		} catch {
			return NextResponse.json(
				{ error: "Baza nie zwróciła identyfikatora zapisanej gry." },
				{ status: 502 },
			);
		}
		const insertedGame =
			Array.isArray(insertedGames) && isRecord(insertedGames[0])
				? insertedGames[0]
				: null;
		if (!insertedGame || !isDatabaseId(insertedGame.id)) {
			return NextResponse.json(
				{ error: "Baza nie zwróciła identyfikatora zapisanej gry." },
				{ status: 502 },
			);
		}

		databaseGameId = insertedGame.id;
		if (!setDatabaseGameId(gameId, databaseGameId)) {
			return NextResponse.json(
				{ error: "Nie udało się przygotować zapisu rund." },
				{ status: 500 },
			);
		}
	}

	const roundsUrl = new URL("/rest/v1/rounds", config.origin);
	try {
		const roundsResponse = await fetch(roundsUrl, {
			method: "POST",
			cache: "no-store",
			headers: {
				...getSupabaseRestHeaders(config.apiKey),
				"Content-Type": "application/json",
				Prefer: "return=minimal",
			},
			body: JSON.stringify(
				completed.game.rounds.map(round => ({
					game_id: databaseGameId,
					points: round.points,
					city_name: round.cityName,
				})),
			),
		});

		if (!roundsResponse.ok) {
			return NextResponse.json(
				{ error: await databaseError(roundsResponse, "rounds") },
				{ status: 502 },
			);
		}
	} catch (error) {
		console.error(
			"Round insert request failed:",
			error instanceof Error ? error.message : "Unknown network error.",
		);
		return NextResponse.json(
			{ error: "Nie udało się połączyć z bazą danych podczas zapisu rund." },
			{ status: 502 },
		);
	}

	const gamesUrl = new URL("/rest/v1/games", config.origin);
	gamesUrl.searchParams.set("id", `eq.${databaseGameId}`);
	try {
		const gameResponse = await fetch(gamesUrl, {
			method: "PATCH",
			cache: "no-store",
			headers: {
				...getSupabaseRestHeaders(config.apiKey),
				"Content-Type": "application/json",
				Prefer: "return=minimal",
			},
			body: JSON.stringify({ is_finished: true }),
		});

		if (!gameResponse.ok) {
			return NextResponse.json(
				{ error: await databaseError(gameResponse, "games") },
				{ status: 502 },
			);
		}
	} catch (error) {
		console.error(
			"Game completion update failed:",
			error instanceof Error ? error.message : "Unknown network error.",
		);
		return NextResponse.json(
			{ error: "Nie udało się oznaczyć gry jako ukończonej." },
			{ status: 502 },
		);
	}

	if (!markGameAsSaved(gameId)) {
		return NextResponse.json(
			{ error: "Gra została zapisana, ale nie udało się potwierdzić zapisu." },
			{ status: 500 },
		);
	}

	return NextResponse.json({ saved: true });
}
