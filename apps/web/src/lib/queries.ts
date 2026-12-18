import {
  handleProblem,
  type CatalogGame,
  type CatalogSearchDto,
  type DebriefInput,
  type DeletedMissionDto,
  type DiscoverDto,
  type DiscoverShelfId,
  type GameIntelDto,
  type HealthDto,
  type MissionDto,
  type MissionListDto,
  type MissionResultDto,
  type NewMissionInput,
  type ProfileDto,
  type ShelfPageDto,
  type SignInProvider,
} from "@mission-complete/core";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCelebrate } from "../rewards/RewardsProvider";
import { api, isSignedOut } from "./api";
import { authClient, orThrow } from "./auth";
import { celebrationTitle } from "./celebrate";

export const queryKeys = {
  health: ["health"] as const,
  handle: (handle: string) => ["handles", handle.toLowerCase()] as const,
  session: ["session"] as const,
  linkedProviders: ["session", "providers"] as const,
  profile: ["profile"] as const,
  missions: ["missions"] as const,
  search: (query: string) => ["catalog", "search", query] as const,
  game: (id: string) => ["catalog", "game", id] as const,
  intel: (id: string) => ["catalog", "intel", id] as const,
  discover: ["catalog", "discover"] as const,
  shelf: (id: DiscoverShelfId) => ["catalog", "shelf", id] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => api<HealthDto>("/health"),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** Whether this server offers any way to sign in: a code by email, or a provider. */
export function useCanSignIn() {
  const health = useHealth();
  return Boolean(health.data && (health.data.email || health.data.signIn.length > 0));
}

/** Who's using the app: a guest or a signed-in player, or null before anyone has started. */
const sessionQuery = queryOptions({
  queryKey: queryKeys.session,
  queryFn: () => orThrow(authClient.getSession()),
  staleTime: 5 * 60_000,
});

export function useSession() {
  return useQuery(sessionQuery);
}

/** The sign-in methods linked to the signed-in account, such as "google". */
export function useLinkedProviders({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: queryKeys.linkedProviders,
    queryFn: () => orThrow(authClient.listAccounts()),
    select: (accounts) => (accounts ?? []).map((account) => account.providerId),
    enabled,
  });
}

/** Forgets the last player's data, after signing out or deleting an account. */
function forgetPlayer(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: queryKeys.linkedProviders });
  queryClient.setQueryData(queryKeys.session, null);
  queryClient.removeQueries({ queryKey: queryKeys.profile });
  queryClient.removeQueries({ queryKey: queryKeys.missions });
}

/**
 * Starts a guest: use the app now, sign in later. The player's data loads once the new session
 * is in the cache, since it waits for one.
 */
async function startGuest(queryClient: QueryClient) {
  await orThrow(authClient.signIn.anonymous());
  await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
}

export function useContinueAsGuest() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: () => startGuest(queryClient) });
}

/**
 * Leaves for the provider's sign-in page. The provider sends the player back to the page they
 * were on, with ?error= on it if signing in failed. A guest's progress moves to the account, unless
 * it has its own.
 */
export function useSignIn() {
  return useMutation({
    mutationFn: (provider: SignInProvider) => {
      const here = pageWithoutSignInError();
      return orThrow(
        authClient.signIn.social({ provider, callbackURL: here, errorCallbackURL: here }),
      );
    },
  });
}

/**
 * After signing in without leaving the page: the new session, then the player's data afresh,
 * since a guest's may have moved to the account or been replaced by the account's own.
 */
async function settleSignIn(queryClient: QueryClient) {
  const session = await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
  queryClient.removeQueries({ queryKey: queryKeys.linkedProviders });
  await Promise.all([
    queryClient.resetQueries({ queryKey: queryKeys.profile }),
    queryClient.resetQueries({ queryKey: queryKeys.missions }),
  ]);
  return session?.user ?? null;
}

/**
 * Emails a code to sign in or create an account with. `captcha` is the bot check's token, when the
 * server asks for one.
 */
export function useSendCode() {
  return useMutation({
    mutationFn: ({ email, captcha }: { email: string; captcha: string | null }) =>
      orThrow(
        authClient.emailOtp.sendVerificationOtp(
          { email, type: "sign-in" },
          captcha ? { headers: { "x-captcha-response": captcha } } : undefined,
        ),
      ),
  });
}

/**
 * Signs in with an emailed code, creating the account when the address has none, named as the form
 * asked. An address that already has an account signs in to it unchanged. A guest's progress
 * moves to the account, unless it has its own.
 */
export function useSignInWithCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      email,
      code,
      name,
      handle,
    }: {
      email: string;
      code: string;
      name?: string;
      handle?: string;
    }) => {
      await orThrow(
        authClient.signIn.emailOtp({
          email,
          otp: code,
          ...(name ? { name } : {}),
          ...(handle ? { username: handle, displayUsername: handle } : {}),
        }),
      );
      return settleSignIn(queryClient);
    },
  });
}

/** Whether nobody has a handle yet. Only asked about handles that follow the rules. */
export function useHandleAvailability(handle: string) {
  return useQuery({
    queryKey: queryKeys.handle(handle),
    queryFn: () => orThrow(authClient.isUsernameAvailable({ username: handle })),
    select: (result) => result?.available ?? false,
    enabled: handle !== "" && handleProblem(handle) === null,
    staleTime: 30_000,
  });
}

/** Changes the signed-in player's display name, handle or both. */
export function useUpdateNames() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, handle }: { name?: string; handle?: string }) => {
      await orThrow(
        authClient.updateUser({
          ...(name !== undefined ? { name } : {}),
          ...(handle !== undefined ? { username: handle, displayUsername: handle } : {}),
        }),
      );
      await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}

/** The current page's path and query, less the error a failed sign-in adds. */
export function pageWithoutSignInError() {
  const url = new URL(window.location.href);
  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  return url.pathname + url.search;
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => orThrow(authClient.signOut()),
    onSuccess: () => forgetPlayer(queryClient),
  });
}

/** Deletes the player and everything they've logged: a guest starting over, or an account. */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ guest }: { guest: boolean }) =>
      guest ? orThrow(authClient.deleteAnonymousUser()) : orThrow(authClient.deleteUser()),
    onSuccess: () => forgetPlayer(queryClient),
  });
}

/**
 * The player's own data. It waits until there's a session, and a 401 means the session ended
 * elsewhere (signed out in another tab, or the account deleted), so the session is checked again.
 */
function usePlayerQuery<T>(queryKey: readonly string[], path: string) {
  const queryClient = useQueryClient();
  const session = useSession();
  return useQuery({
    queryKey,
    queryFn: async () => {
      try {
        return await api<T>(path);
      } catch (error) {
        if (isSignedOut(error)) void queryClient.invalidateQueries({ queryKey: queryKeys.session });
        throw error;
      }
    },
    enabled: Boolean(session.data),
  });
}

export function useProfile() {
  return usePlayerQuery<ProfileDto>(queryKeys.profile, "/me");
}

export function useMissions() {
  return usePlayerQuery<MissionListDto>(queryKeys.missions, "/me/missions");
}

export function useCatalogSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: queryKeys.search(q.toLowerCase()),
    queryFn: ({ signal }) =>
      api<CatalogSearchDto>(`/catalog/search?q=${encodeURIComponent(q)}`, { signal }),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

/** A game's full catalog entry, with the play times that search results leave out. */
export const catalogGameQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.game(id),
    queryFn: ({ signal }) =>
      api<CatalogGame>(`/catalog/games/${encodeURIComponent(id)}`, { signal }),
    staleTime: 60 * 60_000,
  });

export function useCatalogGame(id: string) {
  return useQuery(catalogGameQuery(id));
}

/**
 * Trivia about a game: makers, scores, awards and more. Null when the catalog has none. Pass null
 * for no game, to skip the request.
 */
export function useGameIntel(id: string | null) {
  return useQuery({
    queryKey: queryKeys.intel(id ?? ""),
    queryFn:
      id === null
        ? skipToken
        : ({ signal }) =>
            api<GameIntelDto | null>(`/catalog/games/${encodeURIComponent(id)}/intel`, {
              signal,
            }),
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });
}

/** Lists to browse on Acquire: popular, new, upcoming and all-time greats. */
export function useDiscover() {
  return useQuery({
    queryKey: queryKeys.discover,
    queryFn: ({ signal }) => api<DiscoverDto>("/catalog/discover", { signal }),
    staleTime: 30 * 60_000,
  });
}

/** One of Acquire's lists in full, a page at a time. */
export function useShelf(id: DiscoverShelfId) {
  return useInfiniteQuery({
    queryKey: queryKeys.shelf(id),
    queryFn: ({ pageParam, signal }) =>
      api<ShelfPageDto>(`/catalog/discover/${id}?page=${pageParam}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
    staleTime: 30 * 60_000,
  });
}

/** Puts the mission first in the cached list, replacing its old copy. Lists are newest first. */
function withMissionFirst(list: MissionListDto | undefined, mission: MissionDto) {
  if (!list) return list;
  return { missions: [mission, ...list.missions.filter((entry) => entry.id !== mission.id)] };
}

/** Shared by every action that pays XP: update the caches, then celebrate. */
function useRewardedMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<MissionResultDto>,
) {
  const queryClient = useQueryClient();
  const celebrate = useCelebrate();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      queryClient.setQueryData<MissionListDto>(queryKeys.missions, (list) =>
        withMissionFirst(list, result.mission),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      celebrate({
        title: celebrationTitle(result.rewards),
        gameName: result.mission.game.name,
        rewards: result.rewards,
      });
    },
  });
}

export function useAddMission() {
  const queryClient = useQueryClient();
  return useRewardedMutation(async (input: NewMissionInput) => {
    // Adding a first game from Acquire is a fine way to start: it makes the visitor a guest.
    if (!(await queryClient.ensureQueryData(sessionQuery))) await startGuest(queryClient);
    return api<MissionResultDto>("/me/missions", { method: "POST", json: input });
  });
}

export function useDebrief() {
  return useRewardedMutation(
    ({ missionId, debrief }: { missionId: string; debrief: DebriefInput }) =>
      api<MissionResultDto>(`/me/missions/${missionId}/debriefs`, {
        method: "POST",
        json: debrief,
      }),
  );
}

/** Changes one mission in the cached list, where it is. */
function withMission(
  list: MissionListDto | undefined,
  missionId: string,
  change: (mission: MissionDto) => MissionDto,
) {
  if (!list) return list;
  return {
    missions: list.missions.map((mission) =>
      mission.id === missionId ? change(mission) : mission,
    ),
  };
}

/**
 * Stars or unstars a game in one tap. The star changes at once, and changes back if the save
 * fails. It only celebrates when the star unlocks an achievement.
 */
export function useToggleFavourite() {
  const queryClient = useQueryClient();
  const celebrate = useCelebrate();
  return useMutation({
    mutationFn: ({ mission, favourite }: { mission: MissionDto; favourite: boolean }) =>
      api<MissionResultDto>(`/me/missions/${mission.id}/debriefs`, {
        method: "POST",
        json: { favourite } satisfies DebriefInput,
      }),
    onMutate: async ({ mission, favourite }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.missions });
      const before = queryClient.getQueryData<MissionListDto>(queryKeys.missions);
      queryClient.setQueryData<MissionListDto>(queryKeys.missions, (list) =>
        withMission(list, mission.id, (entry) => ({ ...entry, favourite })),
      );
      return { before };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(queryKeys.missions, context?.before);
    },
    onSuccess: ({ mission, rewards }) => {
      queryClient.setQueryData<MissionListDto>(queryKeys.missions, (list) =>
        withMission(list, mission.id, () => mission),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      if (rewards.xpGained > 0 || rewards.achievements.length > 0) {
        celebrate({ title: "Hall of Fame", gameName: mission.game.name, rewards });
      }
    },
  });
}

export function useRemoveMission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (missionId: string) =>
      api<DeletedMissionDto>(`/me/missions/${missionId}`, { method: "DELETE" }),
    onSuccess: (_result, missionId) => {
      queryClient.setQueryData<MissionListDto>(queryKeys.missions, (list) =>
        list ? { missions: list.missions.filter((mission) => mission.id !== missionId) } : list,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}
