import { Suspense } from "react";
import PolandMapWrapper from "@/components/PolandMapWrapper";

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
	const cartoApiKey = process.env.CARTO_API_KEY;
	const tileUrl = cartoApiKey
		? `https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png?key=${cartoApiKey}`
		: "https://basemaps.cartocdn.com/rastertiles/light_nolabels/{z}/{x}/{y}.png";

	return (
		<PolandMapWrapper
			initialCities={[]}
			initialGameId={null}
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
