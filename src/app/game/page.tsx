import { Suspense } from "react";
import { connection } from "next/server";
import PolandMapWrapper from "@/components/PolandMapWrapper";
import { fetchRandomGameCities } from "@/lib/random-cities";
import { createServerGame } from "@/lib/game-server";

type GamePageProps = {
	searchParams: Promise<{ nick?: string | string[] }>;
};

async function GameFromSearchParams({
	searchParams,
}: {
	searchParams: GamePageProps["searchParams"];
}) {
	const { nick } = await searchParams;
	const playerName = (Array.isArray(nick) ? nick[0] : nick)?.trim().slice(0, 24) ?? "";

	return <RandomCityGame playerName={playerName} />;
}

async function RandomCityGame({ playerName }: { playerName: string }) {
	await connection();
	const result = await fetchRandomGameCities(1);
	const cartoApiKey = process.env.CARTO_API_KEY;
	const tileUrl = cartoApiKey
		? `https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png?key=${cartoApiKey}`
		: "https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png";

	if (!result.ok) {
		return (
			<PolandMapWrapper
				initialCities={[]}
				initialGameId={null}
				initialError={result.error}
				playerName={playerName}
				tileUrl={tileUrl}
			/>
		);
	}

	const game = createServerGame(result.cities);
	return (
		<PolandMapWrapper
			initialCities={game.cities}
			initialGameId={game.gameId}
			initialError={null}
			playerName={playerName}
			tileUrl={tileUrl}
		/>
	);
}

export default function GamePage({ searchParams }: GamePageProps) {
	return (
		<Suspense
			fallback={
				<div className="flex h-screen w-full items-center justify-center text-sm text-slate-600">
					Losowanie miast...
				</div>
			}>
			<GameFromSearchParams searchParams={searchParams} />
		</Suspense>
	);
}
