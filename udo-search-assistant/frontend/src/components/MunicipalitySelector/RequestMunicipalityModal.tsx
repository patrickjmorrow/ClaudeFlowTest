import React, { useState } from 'react';
import { Dialog } from '@headlessui/react';
import { XMarkIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from 'react-query';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { municipalityService } from '@/services/municipalityService';
import { MunicipalityRequest } from '@/types';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import TextArea from '@/components/ui/TextArea';
import Select from '@/components/ui/Select';

interface RequestMunicipalityModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

interface FormData {
  municipalityName: string;
  state: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  requestReason: string;
  udoDocumentUrl: string;
  priority: 'low' | 'medium' | 'high';
}

const US_STATES = [
  { value: 'AL', label: 'Alabama' },
  { value: 'AK', label: 'Alaska' },
  { value: 'AZ', label: 'Arizona' },
  { value: 'AR', label: 'Arkansas' },
  { value: 'CA', label: 'California' },
  { value: 'CO', label: 'Colorado' },
  { value: 'CT', label: 'Connecticut' },
  { value: 'DE', label: 'Delaware' },
  { value: 'FL', label: 'Florida' },
  { value: 'GA', label: 'Georgia' },
  { value: 'HI', label: 'Hawaii' },
  { value: 'ID', label: 'Idaho' },
  { value: 'IL', label: 'Illinois' },
  { value: 'IN', label: 'Indiana' },
  { value: 'IA', label: 'Iowa' },
  { value: 'KS', label: 'Kansas' },
  { value: 'KY', label: 'Kentucky' },
  { value: 'LA', label: 'Louisiana' },
  { value: 'ME', label: 'Maine' },
  { value: 'MD', label: 'Maryland' },
  { value: 'MA', label: 'Massachusetts' },
  { value: 'MI', label: 'Michigan' },
  { value: 'MN', label: 'Minnesota' },
  { value: 'MS', label: 'Mississippi' },
  { value: 'MO', label: 'Missouri' },
  { value: 'MT', label: 'Montana' },
  { value: 'NE', label: 'Nebraska' },
  { value: 'NV', label: 'Nevada' },
  { value: 'NH', label: 'New Hampshire' },
  { value: 'NJ', label: 'New Jersey' },
  { value: 'NM', label: 'New Mexico' },
  { value: 'NY', label: 'New York' },
  { value: 'NC', label: 'North Carolina' },
  { value: 'ND', label: 'North Dakota' },
  { value: 'OH', label: 'Ohio' },
  { value: 'OK', label: 'Oklahoma' },
  { value: 'OR', label: 'Oregon' },
  { value: 'PA', label: 'Pennsylvania' },
  { value: 'RI', label: 'Rhode Island' },
  { value: 'SC', label: 'South Carolina' },
  { value: 'SD', label: 'South Dakota' },
  { value: 'TN', label: 'Tennessee' },
  { value: 'TX', label: 'Texas' },
  { value: 'UT', label: 'Utah' },
  { value: 'VT', label: 'Vermont' },
  { value: 'VA', label: 'Virginia' },
  { value: 'WA', label: 'Washington' },
  { value: 'WV', label: 'West Virginia' },
  { value: 'WI', label: 'Wisconsin' },
  { value: 'WY', label: 'Wyoming' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low - Nice to have' },
  { value: 'medium', label: 'Medium - Needed for project' },
  { value: 'high', label: 'High - Urgent for current work' },
];

export default function RequestMunicipalityModal({
  isOpen,
  onClose,
  initialQuery = '',
}: RequestMunicipalityModalProps) {
  const queryClient = useQueryClient();
  
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    defaultValues: {
      municipalityName: initialQuery,
      state: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      requestReason: '',
      udoDocumentUrl: '',
      priority: 'medium',
    },
  });

  const requestMutation = useMutation(municipalityService.requestMunicipality, {
    onSuccess: (newRequest) => {
      toast.success('Municipality request submitted successfully!');
      queryClient.invalidateQueries(['municipalityRequests']);
      reset();
      onClose();
    },
    onError: (error: any) => {
      toast.error(error.message || 'Failed to submit request');
    },
  });

  const onSubmit = (data: FormData) => {
    requestMutation.mutate(data);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={handleClose}
      className="relative z-50"
    >
      <div className="fixed inset-0 bg-black/30" />
      
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className={clsx(
          'w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl',
          'max-h-[90vh] overflow-y-auto'
        )}>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-100">
                <MapPinIcon className="h-6 w-6 text-primary-600" />
              </div>
              <div className="ml-3">
                <Dialog.Title className="text-lg font-medium text-gray-900">
                  Request Municipality
                </Dialog.Title>
                <p className="text-sm text-gray-500">
                  Help us expand our database
                </p>
              </div>
            </div>
            <button
              onClick={handleClose}
              className="rounded-md p-1 text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Municipality Name"
                  placeholder="Enter municipality name"
                  error={errors.municipalityName?.message}
                  {...register('municipalityName', {
                    required: 'Municipality name is required',
                    minLength: {
                      value: 2,
                      message: 'Municipality name must be at least 2 characters',
                    },
                  })}
                />
              </div>

              <Select
                label="State"
                options={US_STATES}
                error={errors.state?.message}
                {...register('state', {
                  required: 'State is required',
                })}
              />

              <Select
                label="Priority"
                options={PRIORITY_OPTIONS}
                error={errors.priority?.message}
                {...register('priority', {
                  required: 'Priority is required',
                })}
              />

              <Input
                label="Your Name"
                placeholder="Enter your full name"
                error={errors.contactName?.message}
                {...register('contactName', {
                  required: 'Your name is required',
                  minLength: {
                    value: 2,
                    message: 'Name must be at least 2 characters',
                  },
                })}
              />

              <Input
                label="Email Address"
                type="email"
                placeholder="your.email@example.com"
                error={errors.contactEmail?.message}
                {...register('contactEmail', {
                  required: 'Email is required',
                  pattern: {
                    value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                    message: 'Invalid email address',
                  },
                })}
              />

              <div className="sm:col-span-2">
                <Input
                  label="Phone Number (Optional)"
                  placeholder="(555) 123-4567"
                  error={errors.contactPhone?.message}
                  {...register('contactPhone')}
                />
              </div>

              <div className="sm:col-span-2">
                <Input
                  label="UDO Document URL (Optional)"
                  placeholder="https://example.com/udo-document.pdf"
                  error={errors.udoDocumentUrl?.message}
                  {...register('udoDocumentUrl', {
                    pattern: {
                      value: /^https?:\/\/.+/i,
                      message: 'Please enter a valid URL',
                    },
                  })}
                />
                <p className="mt-1 text-xs text-gray-500">
                  If you know where the municipality's UDO document is located online
                </p>
              </div>

              <div className="sm:col-span-2">
                <TextArea
                  label="Reason for Request"
                  placeholder="Please explain why you need this municipality added..."
                  rows={3}
                  error={errors.requestReason?.message}
                  {...register('requestReason', {
                    required: 'Please provide a reason for this request',
                    minLength: {
                      value: 10,
                      message: 'Please provide more detail about your request',
                    },
                  })}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={isSubmitting}
                disabled={isSubmitting}
              >
                Submit Request
              </Button>
            </div>
          </form>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}