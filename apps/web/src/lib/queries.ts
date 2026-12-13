import type {
  CatalogSearchDto,
  DebriefInput,
  DeletedMissionDto,
  HealthDto,
  MissionDto,
  MissionListDto,
  MissionResultDto,
  NewMissionInput,
  ProfileDto,
} from "@mission-complete/core";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCelebrate } from "../rewards/RewardsProvider";
import { api } from "./api";
import { celebrationTitle } from "./celebrate";

export const queryKeys = {
  health: ["health"] as const,
  profile: ["profile"] as const,
  missions: ["missions"] as const,
  search: (query: string) => ["catalog", "search", query] as const,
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
