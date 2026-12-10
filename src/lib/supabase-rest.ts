type SupabaseRestConfig =
	| { ok: true; origin: string; apiKey: string }
	| { ok: false; error: string };

export function getSupabaseRestConfig(): SupabaseRestConfig {
	const apiKey =
		process.env.SUPABASE_API_KEY ??
		process.env.NEXT_PUBLIC_SUPABASE_API_KEY ??
		process.env.SUPABASE_ANON_KEY;
	const configuredUrl =
		process.env.SUPABASE_URL ?? process.env.GET_RANDOM_COUNTRY;

	if (!apiKey || !configuredUrl) {
		return { ok: false, error: "Brak konfiguracji dostępu do bazy danych." };
	}

	try {
		return { ok: true, origin: new URL(configuredUrl).origin, apiKey };
	} catch {
		return {
			ok: false,
			error: "Nieprawidłowa konfiguracja adresu bazy danych.",
		};
	}
}

export function getSupabaseRestHeaders(apiKey: string): HeadersInit {
	return {
		apikey: apiKey,
		...(apiKey.startsWith("eyJ")
			? { Authorization: `Bearer ${apiKey}` }
			: {}),
	};
}
