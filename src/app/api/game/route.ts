import { NextResponse } from "next/server";
import { fetchRandomGameCities } from "@/lib/random-cities";
import { createServerGame } from "@/lib/game-server";

export async function POST() {
	const result = await fetchRandomGameCities(1);

	if (!result.ok) {
		return NextResponse.json({ error: result.error }, { status: 502 });
	}

	const game = createServerGame(result.cities);
	return NextResponse.json(game);
}
