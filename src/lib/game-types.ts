export type TargetCity = {
	id?: string;
	city: string;
	lat: number;
	lng: number;
	adminName?: string | null;
};

export type PublicTargetCity = {
	id: string;
	city: string;
};

export type GuessRequest = {
	gameId: string;
	roundIndex: number;
	cityId: string;
	lat: number;
	lng: number;
};

export type GuessResponse = {
	city: string;
	lat: number;
	lng: number;
	distanceKm: number;
	score: number;
};

export const ROUNDS_PER_GAME = 5;
