import { api } from './api';

export const leadApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getLeads: builder.query({
      query: (params) => ({
        url: '/leads',
        params,
      }),
      // LIST, so a delete can refresh lists without refetching the lead it just deleted.
      providesTags: [{ type: 'Lead', id: 'LIST' }],
      keepUnusedDataFor: 0,
    }),

    getLeadById: builder.query({
      query: (id) => `/leads/${id}`,
      providesTags: (result, error, id) => [{ type: 'Lead', id }],
      // The server marks a lead read when it's opened, so clear its unread dot in any loaded list too.
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        for (const args of leadApi.util.selectCachedArgsForQuery(getState(), 'getLeads')) {
          dispatch(leadApi.util.updateQueryData('getLeads', args, (draft) => {
            const row = draft?.data?.find((l) => l._id === id);
            if (row) row.isRead = true;
          }));
        }
      },
    }),

    createLead: builder.mutation({
      query: (body) => ({
        url: '/leads',
        method: 'POST',
        body,
      }),
      // The server also creates an inactive client for every new lead.
      invalidatesTags: ['Lead', 'LeadStats', 'Client'],
    }),

    updateLead: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leads/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Lead', id },
        'Lead',
        'Client',
        'LeadStats',
      ],
    }),

    deleteLead: builder.mutation({
      query: (id) => ({
        url: `/leads/${id}`,
        method: 'DELETE',
      }),
      // Lists only: refetching the deleted lead itself would flash "not found" while the screen closes.
      invalidatesTags: [{ type: 'Lead', id: 'LIST' }, 'LeadStats', 'Client'],
    }),

    // Admin only. The server's 409 "A deleted lead has this email" carries errors[0].deletedLeadId for admins.
    restoreLead: builder.mutation({
      query: (id) => ({
        url: `/leads/${id}/restore`,
        method: 'POST',
      }),
      invalidatesTags: ['Lead', 'LeadStats', 'Client'], // restoring may recreate its client
    }),

    bulkDeleteLeads: builder.mutation({
      query: (ids) => ({
        url: '/leads/bulk',
        method: 'DELETE',
        body: { ids },
      }),
      invalidatesTags: ['Lead', 'LeadStats', 'Client'], // their unused clients go too
    }),

    bulkUpdateLeads: builder.mutation({
      query: ({ ids, data }) => ({
        url: '/leads/bulk',
        method: 'PATCH',
        body: { ids, data },
      }),
      invalidatesTags: ['Lead', 'LeadStats'],
    }),

    addLeadNote: builder.mutation({
      query: ({ id, text }) => ({
        url: `/leads/${id}/notes`,
        method: 'POST',
        body: { text },
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'Lead', id }],
    }),

    // Optional { search, status, brand, source }, the same filters as getLeads.
    getLeadStats: builder.query({
      query: (params) => ({ url: '/leads/stats', params }),
      providesTags: ['LeadStats'],
      keepUnusedDataFor: 0,
    }),
  }),
});

export const {
  useGetLeadsQuery,
  useGetLeadByIdQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useDeleteLeadMutation,
  useRestoreLeadMutation,
  useBulkDeleteLeadsMutation,
  useBulkUpdateLeadsMutation,
  useAddLeadNoteMutation,
  useGetLeadStatsQuery,
} = leadApi;
