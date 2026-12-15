"use client";

import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type LeaderboardGame = {
	id: string;
	username: string;
	points: number;
	rounds: { cityName: string; points: number }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isLeaderboardGame(value: unknown): value is LeaderboardGame {
	if (!isRecord(value) || !Array.isArray(value.rounds)) return false;
	return (
		typeof value.id === "string" &&
		typeof value.username === "string" &&
		typeof value.points === "number" &&
		Number.isFinite(value.points) &&
		value.rounds.every(
			(round: unknown) =>
				isRecord(round) &&
				typeof round.cityName === "string" &&
				typeof round.points === "number" &&
				Number.isFinite(round.points),
		)
	);
}

function isLeaderboardResponse(
	value: unknown,
): value is { games: LeaderboardGame[]; error?: string } {
	return (
		isRecord(value) &&
		Array.isArray(value.games) &&
		value.games.every(isLeaderboardGame)
	);
}

export default function StartScreen() {
	const router = useRouter();
	const [nick, setNick] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [leaderboard, setLeaderboard] = useState<LeaderboardGame[]>([]);
	const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
	const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(true);
	const [expandedGameId, setExpandedGameId] = useState<string | null>(null);

	useEffect(() => {
		let isActive = true;
		void fetch("/api/leaderboard")
			.then(async response => {
				const payload: unknown = await response.json();
				if (!response.ok) {
					const message =
						payload &&
						typeof payload === "object" &&
						typeof (payload as Record<string, unknown>).error === "string"
							? (payload as { error: string }).error
							: "Nie udało się pobrać rankingu.";
					throw new Error(message);
				}
				if (!isLeaderboardResponse(payload)) {
					throw new Error("Otrzymano nieprawidłowe dane rankingu.");
				}
				if (isActive) setLeaderboard(payload.games);
			})
			.catch(fetchError => {
				if (isActive) {
					setLeaderboardError(
						fetchError instanceof Error
							? fetchError.message
							: "Nie udało się pobrać rankingu.",
					);
				}
			})
			.finally(() => {
				if (isActive) setIsLoadingLeaderboard(false);
			});

		return () => {
			isActive = false;
		};
	}, []);

	function handleStart(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const playerName = nick.trim();
		if (!playerName) {
			setError("Wpisz nick, aby rozpocząć grę.");
			return;
		}

		router.push(`/game?nick=${encodeURIComponent(playerName.slice(0, 20))}`);
	}

	return (
		<main className="relative min-h-screen overflow-hidden bg-[#f4f6f2] text-slate-950">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_10%,rgba(16,185,129,0.12),transparent_35%),radial-gradient(ellipse_at_90%_85%,rgba(59,130,246,0.08),transparent_30%)]"
			/>
			<div className="relative mx-auto max-w-7xl px-5 pb-10 sm:px-8 lg:px-12">
				<header className="flex h-20 items-center justify-between border-b border-slate-200/80">
					<Link
						href="/"
						className="flex items-center gap-3"
						aria-label="Geoguesser — strona główna">
						<span className="flex size-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
							<svg
								aria-hidden="true"
								viewBox="0 0 24 24"
								fill="none"
								className="size-6">
								<path
									d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"
									stroke="currentColor"
									strokeWidth="1.8"
								/>
								<circle
									cx="12"
									cy="9"
									r="2.4"
									stroke="currentColor"
									strokeWidth="1.8"
								/>
							</svg>
						</span>
						<span className="text-xl font-black tracking-tight">
							GeoGuesser
						</span>
					</Link>
				</header>

				<div className="grid gap-12 py-10 lg:grid-cols-[1fr_0.88fr] lg:items-center lg:gap-16 lg:py-16">
					<section className="max-w-2xl">
						<div className="mb-6 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3.5 py-2 text-xs font-bold tracking-wide text-emerald-900">
							<span className="size-2 rounded-full bg-emerald-600" />
							GEOGRAFICZNA GRA W POLSKĘ
						</div>
						<h1 className="text-5xl leading-[1.05] font-black tracking-tight text-slate-950 sm:text-6xl lg:text-7xl">
							Jak dobrze
							<br />
							znasz <span className="text-emerald-700">Polskę?</span>
						</h1>
						<p className="mt-6 max-w-lg text-lg leading-8 text-slate-600">
							Sprawdź swoją orientację w terenie. Zaznacz na mapie, gdzie leży
							wylosowane miasto, i zdobądź jak najwięcej punktów.
						</p>

						<form
							onSubmit={handleStart}
							className="mt-9 max-w-md rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_16px_50px_-25px_rgba(15,23,42,0.28)]">
							<label
								htmlFor="player-nick"
								className="mb-2 block px-2 pt-2 text-xs font-bold tracking-wide text-slate-500">
								TWÓJ NICK
							</label>
							<div className="flex flex-col gap-2 sm:flex-row">
								<input
									id="player-nick"
									name="nick"
									autoComplete="nickname"
									maxLength={20}
									required
									value={nick}
									onChange={event => {
										setNick(event.target.value);
										setError(null);
									}}
									aria-describedby={error ? "nick-error" : "nick-hint"}
									aria-invalid={Boolean(error)}
									placeholder="np. MapaMistrz"
									className="mx-1 h-12 min-h-12 w-full min-w-0 flex-none rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-100 sm:w-auto sm:flex-1"
								/>
								<button
									type="submit"
									className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
									Rozpocznij grę
									<svg
										aria-hidden="true"
										viewBox="0 0 20 20"
										fill="none"
										className="size-4">
										<path
											d="M4 10h12m-5-5 5 5-5 5"
											stroke="currentColor"
											strokeWidth="1.8"
											strokeLinecap="round"
											strokeLinejoin="round"
										/>
									</svg>
								</button>
							</div>
							<p
								id={error ? "nick-error" : "nick-hint"}
								aria-live="polite"
								className={`px-2 pt-2 pb-1 text-xs ${error ? "text-red-700" : "text-slate-500"}`}>
								{error ?? "Maksymalnie 20 znaków."}
							</p>
						</form>

						<div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-600">
							<span className="inline-flex items-center gap-2">
								<span className="font-bold text-emerald-700">01</span> 5 rund
							</span>
							<span className="inline-flex items-center gap-2">
								<span className="font-bold text-emerald-700">02</span> Polska na
								mapie
							</span>
							<span className="inline-flex items-center gap-2">
								<span className="font-bold text-emerald-700">03</span> Do 25 000
								punktów
							</span>
						</div>
					</section>

					<section
						aria-labelledby="leaderboard-title"
						className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_70px_-35px_rgba(15,23,42,0.3)]">
						<div className="flex items-end justify-between border-b border-slate-100 px-5 py-5 sm:px-7">
							<div>
								<p className="text-xs font-bold tracking-[0.16em] text-emerald-700">
									RANKING
								</p>
								<h2
									id="leaderboard-title"
									className="mt-1 text-2xl font-extrabold tracking-tight">
									Top 20 gier
								</h2>
							</div>
							<span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
								ONLINE
							</span>
						</div>
						<div className="max-h-[34rem] overflow-auto">
							<table className="w-full border-collapse text-left text-sm">
								<caption className="sr-only">
									20 najlepszych gier. Kliknij grę, aby zobaczyć wyniki rund.
								</caption>
								<thead className="sticky top-0 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-500">
									<tr>
										<th scope="col" className="px-5 py-3 sm:px-7">
											MIEJSCE
										</th>
										<th scope="col" className="px-3 py-3">
											GRACZ
										</th>
										<th scope="col" className="px-5 py-3 text-right sm:px-7">
											WYNIK
										</th>
									</tr>
								</thead>
								<tbody>
									{isLoadingLeaderboard ? (
										<tr>
											<td
												colSpan={3}
												className="px-5 py-8 text-center text-sm text-slate-500">
												Pobieranie rankingu...
											</td>
										</tr>
									) : leaderboardError ? (
										<tr>
											<td
												colSpan={3}
												role="alert"
												className="px-5 py-8 text-center text-sm text-red-700">
												{leaderboardError}
											</td>
										</tr>
									) : leaderboard.length === 0 ? (
										<tr>
											<td
												colSpan={3}
												className="px-5 py-8 text-center text-sm text-slate-500">
												Brak zapisanych gier.
											</td>
										</tr>
									) : (
										leaderboard.map((entry, index) => {
											const isExpanded = expandedGameId === entry.id;
											return (
												<Fragment key={entry.id}>
													<tr
														className="border-t border-slate-100 transition-colors hover:bg-emerald-50/60">
														<td className="px-5 py-3 sm:px-7">
															<span
																className={`inline-flex size-7 items-center justify-center rounded-lg text-xs font-extrabold ${
																	index < 3
																		? "bg-emerald-100 text-emerald-800"
																		: "bg-slate-100 text-slate-500"
																}`}>
																{index + 1}
															</span>
														</td>
														<td className="px-3 py-3 font-semibold text-slate-800">
															<button
																type="button"
																aria-expanded={isExpanded}
																aria-controls={`rounds-${entry.id}`}
																onClick={() =>
																	setExpandedGameId(
																		isExpanded ? null : entry.id,
																	)
																}
																className="inline-flex cursor-pointer items-center gap-2 text-left hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
																{entry.username}
																<svg
																	aria-hidden="true"
																	viewBox="0 0 20 20"
																	fill="none"
																	className={`size-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}>
																	<path
																		d="m5 7.5 5 5 5-5"
																		stroke="currentColor"
																		strokeWidth="1.7"
																		strokeLinecap="round"
																		strokeLinejoin="round"
																	/>
																</svg>
															</button>
														</td>
														<td className="px-5 py-3 text-right font-bold tabular-nums text-slate-900 sm:px-7">
															{entry.points.toLocaleString("pl-PL")}
															<span className="ml-1 text-xs font-medium text-slate-400">
																pkt
															</span>
														</td>
													</tr>
													{isExpanded && (
														<tr
															key={`${entry.id}-rounds`}
															id={`rounds-${entry.id}`}
															className="bg-slate-50">
															<td colSpan={3} className="px-5 py-3 sm:px-7">
																{entry.rounds.length > 0 ? (
																	<ul className="space-y-2">
																		{entry.rounds.map((round, roundIndex) => (
																			<li
																				key={`${roundIndex}-${round.cityName}`}
																				className="flex items-center justify-between gap-4 text-sm">
																				<span className="text-slate-700">
																					<span className="mr-2 text-xs text-slate-400">
																						Runda {roundIndex + 1}
																					</span>
																					{round.cityName}
																				</span>
																				<span className="shrink-0 font-semibold tabular-nums text-emerald-800">
																					{round.points.toLocaleString("pl-PL")} pkt
																				</span>
																			</li>
																		))}
																	</ul>
																) : (
																	<p className="text-sm text-slate-500">
																		Brak zapisanych rund dla tej gry.
																	</p>
																)}
															</td>
														</tr>
													)}
												</Fragment>
											);
										})
									)}
								</tbody>
							</table>
						</div>
						<p className="border-t border-slate-100 px-5 py-3 text-center text-xs text-slate-400 sm:px-7">
							Kliknij nick gracza, aby zobaczyć miasta i punkty z każdej rundy.
						</p>
					</section>
				</div>
			</div>
		</main>
	);
}
