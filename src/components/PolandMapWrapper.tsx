"use client";

import dynamic from "next/dynamic";
import type { PublicTargetCity } from "@/lib/game-types";

const PolandMap = dynamic(() => import("@/components/PolandMap"), {
	ssr: false,
});

export default function PolandMapWrapper({
	initialCities,
	initialGameId,
	initialError,
	playerName,
	tileUrl,
}: {
	initialCities: PublicTargetCity[];
	initialGameId: string | null;
	initialError?: string | null;
	playerName: string;
	tileUrl: string;
}) {
	return (
		<PolandMap
			initialCities={initialCities}
			initialGameId={initialGameId}
			initialError={initialError}
			playerName={playerName}
			tileUrl={tileUrl}
		/>
	);
}
