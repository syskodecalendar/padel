import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useToast } from '../../context/ToastContext';

/** Design prototype only: nothing is saved, sent or requested from the API. */
export const PushPrototypeModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { showToast } = useToast();
  const [title, setTitle] = useState('Weekend tournament');
  const [message, setMessage] = useState('Registration is open. Grab your partner and join us!');
  const field = 'mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-navy-900';
  const simulate = () => {
    showToast({ type: 'info', title: 'Prototype only', message: 'No notification was sent to customers.' });
    onClose();
  };
  return (
    <Modal isOpen onClose={onClose} title="Push notification (prototype)" subtitle="Preview only. Nothing is sent to customers." size="lg"
      footer={<><Button variant="outline" onClick={onClose}>Close</Button><Button onClick={simulate} disabled={!title.trim() || !message.trim()}>Simulate send</Button></>}>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">Title<input className={field} maxLength={60} value={title} onChange={e => setTitle(e.target.value)} /></label>
          <label className="block text-sm font-medium text-slate-700">Message<textarea className={field} rows={4} maxLength={180} value={message} onChange={e => setMessage(e.target.value)} /></label>
        </div>
        <div className="rounded-2xl bg-navy-900 p-4" aria-label="Phone preview">
          <p className="mb-6 text-center text-xs text-slate-300">Phone preview</p>
          <div className="rounded-xl bg-white p-3">
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><Bell className="h-3.5 w-3.5" />Padel Tour · now</p>
            <p className="mt-1.5 break-words text-sm font-semibold text-navy-900">{title || 'Title'}</p>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-600">{message || 'Message'}</p>
          </div>
        </div>
      </div>
    </Modal>
  );
};
