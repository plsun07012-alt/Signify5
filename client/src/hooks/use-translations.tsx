import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import type { Translation, InsertTranslation } from '@shared/schema';

export function useTranslations(limit: number = 20) {
  return useQuery({
    queryKey: [`/api/translations?limit=${limit}`],
  });
}

export function useCreateTranslation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (translation: InsertTranslation) => {
      const response = await apiRequest('POST', '/api/translations', translation);
      return response.json() as Promise<Translation>;
    },
    onSuccess: () => {
      // Invalidate translations queries to refresh the list
      queryClient.invalidateQueries({ queryKey: ['/api/translations'] });
    },
  });
}

export function useTranslation(id: number) {
  return useQuery({
    queryKey: ['/api/translations', id],
    enabled: !!id,
  });
}