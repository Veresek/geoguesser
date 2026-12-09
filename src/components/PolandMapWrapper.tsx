"use client";

import dynamic from "next/dynamic";
import type { TargetCity } from "@/components/PolandMap";

const PolandMap = dynamic(() => import("@/components/PolandMap"), {
	ssr: false,
});

export default function PolandMapWrapper({
	targetCity,
}: {
	targetCity: TargetCity | null;
}) {
	return <PolandMap targetCity={targetCity} />;
}
