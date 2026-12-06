'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Input } from 'antd';
import axios from 'axios';
import { getTodayInAppTimeZone } from '@/utils/timezone';
import CallingCards from './components/CallingCards';
import CallingFormModal from './components/CallingFormModal';
import CallingsTable from './components/CallingsTable';
import { Calling, CallingFormValues } from './types';

const CallingsPage = () => {
    const { message, modal } = App.useApp();
    const queryClient = useQueryClient();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [showCancelled, setShowCancelled] = useState(false);

    const { data: callings, isLoading } = useQuery({
        queryKey: ['bishopric', 'callings'],
        queryFn: async (): Promise<Calling[]> => {
            const { data } = await axios.get<Calling[]>('/api/bishopric/callings');
            return Array.isArray(data) ? data : [];
        }
    });

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['bishopric', 'callings'] });

    const editingCalling = useMemo(() => (editingId ? (callings ?? []).find((calling) => calling.id === editingId) ?? null : null), [callings, editingId]);

    const existingNames = useMemo(() => (callings ?? []).filter((calling) => calling.id !== editingId).map((calling) => calling.person_name), [callings, editingId]);

    const cancelledCount = useMemo(() => (callings ?? []).filter((calling) => calling.date_rejected).length, [callings]);

    const filteredCallings = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return (callings ?? []).filter((calling) => {
            if (!showCancelled && calling.date_rejected) return false;
            if (!term) return true;
            return calling.person_name.toLowerCase().includes(term) || calling.calling_name.toLowerCase().includes(term);
        });
    }, [callings, searchTerm, showCancelled]);

    const saveMutation = useMutation({
        mutationFn: async (values: CallingFormValues) => {
            const resolveDate = (turnedOn: boolean | undefined, originalValue: string | null | undefined): string | null => {
                if (!turnedOn) return null;
                return originalValue ?? getTodayInAppTimeZone();
            };
            const resolveTimestamp = (turnedOn: boolean | undefined, originalValue: string | null | undefined): string | null => {
                if (!turnedOn) return null;
                return originalValue ?? new Date().toISOString();
            };

            const payload = {
                ...values,
                date_scheduled: resolveDate(values.date_scheduled, editingCalling?.date_scheduled),
                date_extended: resolveDate(values.date_extended, editingCalling?.date_extended),
                date_sustained: resolveDate(values.date_sustained, editingCalling?.date_sustained),
                date_set_apart: resolveDate(values.date_set_apart, editingCalling?.date_set_apart),
                date_released: resolveDate(values.date_released, editingCalling?.date_released),
                date_rejected: resolveDate(values.date_rejected, editingCalling?.date_rejected),
                in_lcr_at: resolveTimestamp(values.in_lcr, editingCalling?.in_lcr_at),
                ...(editingId ? {} : { submitted_at: new Date().toISOString() })
            };
            if (editingId) {
                await axios.put(`/api/bishopric/callings/${editingId}`, payload);
            } else {
                await axios.post('/api/bishopric/callings', payload);
            }
        },
        onSuccess: () => {
            message.success('Saved');
            setIsModalOpen(false);
            invalidate();
        },
        onError: () => message.error('Failed to save calling')
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => axios.delete(`/api/bishopric/callings/${id}`),
        onSuccess: () => {
            message.success('Deleted');
            invalidate();
        },
        onError: () => message.error('Failed to delete calling')
    });

    const cleanupMutation = useMutation({
        mutationFn: async () => {
            const { data } = await axios.post<{ removedCount: number }>('/api/bishopric/callings/cleanup');
            return data;
        },
        onSuccess: ({ removedCount }) => {
            message.success(removedCount === 0 ? 'Nothing to clean up' : `Removed ${removedCount} calling${removedCount === 1 ? '' : 's'}`);
            invalidate();
        },
        onError: () => message.error('Failed to clean up')
    });

    const toggleApprovedMutation =useMutation({
        mutationFn: ({ calling, approved }: { calling: Calling; approved: boolean }) => axios.put(`/api/bishopric/callings/${calling.id}`, { ...calling, approved }),
        onSuccess: invalidate,
        onError: () => message.error('Failed to update')
    });

    const toggleInLcrMutation = useMutation({
        mutationFn: ({ calling, in_lcr }: { calling: Calling; in_lcr: boolean }) => axios.put(`/api/bishopric/callings/${calling.id}`, { ...calling, in_lcr, in_lcr_at: in_lcr ? new Date().toISOString() : null }),
        onSuccess: invalidate,
        onError: () => message.error('Failed to update')
    });

    const toggleDateMutation = useMutation({
        mutationFn: ({ calling, field, checked }: { calling: Calling; field: 'date_scheduled' | 'date_extended' | 'date_sustained' | 'date_set_apart'; checked: boolean }) => axios.put(`/api/bishopric/callings/${calling.id}`, { ...calling, [field]: checked ? getTodayInAppTimeZone() : null }),
        onSuccess: invalidate,
        onError: () => message.error('Failed to update')
    });

    const openCreateModal = () => {
        setEditingId(null);
        setIsModalOpen(true);
    };

    const openEditModal = (calling: Calling) => {
        setEditingId(calling.id);
        setIsModalOpen(true);
    };

    const handleDelete = (calling: Calling) => {
        modal.confirm({
            title: `Delete calling for "${calling.person_name}"?`,
            okType: 'danger',
            okText: 'Delete',
            onOk: () => deleteMutation.mutate(calling.id)
        });
    };

    const handleCleanup = () => {
        modal.confirm({
            title: 'Clean up callings?',
            content: 'Permanently removes callings that were set apart and entered in LCR more than 7 days ago.',
            okType: 'danger',
            okText: 'Clean up',
            onOk: () => cleanupMutation.mutateAsync()
        });
    };

    const rowProps = {
        data: filteredCallings,
        loading: isLoading,
        onEdit: openEditModal,
        onDelete: handleDelete,
        onToggleApproved: (calling: Calling, approved: boolean) => toggleApprovedMutation.mutate({ calling, approved }),
        onToggleInLcr: (calling: Calling, in_lcr: boolean) => toggleInLcrMutation.mutate({ calling, in_lcr }),
        onToggleDate: (calling: Calling, field: 'date_scheduled' | 'date_extended' | 'date_sustained' | 'date_set_apart', checked: boolean) => toggleDateMutation.mutate({ calling, field, checked })
    };

    return (
        <section className="relative left-1/2 right-1/2 -mx-[50vw] flex w-screen flex-col gap-4 px-4 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-semibold">Callings</h1>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Button size="large" onClick={handleCleanup} loading={cleanupMutation.isPending} className="w-full sm:w-auto">
                        Clean up
                    </Button>
                    <Button size="large" type="primary" onClick={openCreateModal} className="w-full sm:w-auto">
                        New Calling
                    </Button>
                </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input.Search size="large" allowClear placeholder="Search by name or calling" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="w-full sm:max-w-sm" />
                <Button size="large" type={showCancelled ? 'primary' : 'default'} onClick={() => setShowCancelled((value) => !value)} className="w-full sm:w-auto">
                    {showCancelled ? 'Hide cancelled' : `Show cancelled${cancelledCount ? ` (${cancelledCount})` : ''}`}
                </Button>
            </div>

            <div className="md:hidden">
                <CallingCards {...rowProps} />
            </div>
            <div className="hidden md:block">
                <CallingsTable {...rowProps} />
            </div>

            <CallingFormModal open={isModalOpen} editingCalling={editingCalling} confirmLoading={saveMutation.isPending} existingNames={existingNames} onCancel={() => setIsModalOpen(false)} onSubmit={(values) => saveMutation.mutate(values)} />
        </section>
    );
};

export default CallingsPage;
