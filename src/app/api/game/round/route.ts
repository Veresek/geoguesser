import { NextResponse } from "next/server";
import { appendNextGameCity } from "@/lib/game-server";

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
		typeof record.roundIndex === "number" ? record.roundIndex : Number.NaN;
	if (!gameId) {
		return NextResponse.json(
			{ error: "Brak identyfikatora gry." },
			{ status: 400 },
		);
	}

	const result = await appendNextGameCity(gameId, roundIndex);
	if (!result.ok) {
		return NextResponse.json(
			{ error: result.error },
			{ status: result.status },
		);
	}

	return NextResponse.json({ city: result.city });
}
