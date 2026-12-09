import { NextResponse } from "next/server";
import { submitGuess } from "@/lib/game-server";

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

	if (!body || typeof body !== "object") {
		return NextResponse.json(
			{ error: "Nieprawidłowa treść żądania." },
			{ status: 400 },
		);
	}

	const record = body as Record<string, unknown>;
	const gameId = typeof record.gameId === "string" ? record.gameId : "";
	const roundIndex =
		typeof record.roundIndex === "number"
			? record.roundIndex
			: typeof record.round === "number"
				? record.round - 1
				: Number.NaN;
	const cityId = typeof record.cityId === "string" ? record.cityId : "";
	const lat = typeof record.lat === "number" ? record.lat : Number.NaN;
	const lng =
		typeof record.lng === "number"
			? record.lng
			: typeof record.lon === "number"
				? record.lon
				: Number.NaN;

	if (!gameId || !cityId) {
		return NextResponse.json(
			{ error: "Brak identyfikatora gry lub miasta." },
			{ status: 400 },
		);
	}

	const submitted = submitGuess({ gameId, roundIndex, cityId, lat, lng });
	if (!submitted.ok) {
		return NextResponse.json(
			{ error: submitted.error },
			{ status: submitted.status },
		);
	}

	return NextResponse.json(submitted.result);
}