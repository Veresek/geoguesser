"use client";

import dynamic from "next/dynamic";
import type { TargetCity } from "@/components/PolandMap";

const PolandMap = dynamic(() => import("@/components/PolandMap"), {
	ssr: false,
});

export default function PolandMapWrapper({
	targetCity,
	tileUrl,
}: {
	targetCity: TargetCity | null;
	tileUrl: string;
}) {
	return <PolandMap targetCity={targetCity} tileUrl={tileUrl} />;
}
