import type {
  CatalogGame,
  CatalogSearchDto,
  DebriefInput,
  DeletedMissionDto,
  DiscoverDto,
  DiscoverShelfId,
  GameIntelDto,
  HealthDto,
  MissionDto,
  MissionListDto,
  MissionResultDto,
  NewMissionInput,
  ProfileDto,
  ShelfPageDto,
} from "@mission-complete/core";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCelebrate } from "../rewards/RewardsProvider";
import { api } from "./api";
import { celebrationTitle } from "./celebrate";

export const queryKeys = {
  health: ["health"] as const,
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

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: () => api<ProfileDto>("/me") });
}

export function useMissions() {
  return useQuery({
    queryKey: queryKeys.missions,
    queryFn: () => api<MissionListDto>("/me/missions"),
  });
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
  return useRewardedMutation((input: NewMissionInput) =>
    api<MissionResultDto>("/me/missions", { method: "POST", json: input }),
  );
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
