import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import EntryForm from './EntryForm.jsx';
import { ApiError } from '../api.js';

function renderForm(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn(() => Promise.resolve());
  render(<EntryForm submitLabel="Kaydı ekle" onSubmit={onSubmit} {...props} />);
  return onSubmit;
}

function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('EntryForm', () => {
  afterEach(() => {
    cleanup();
  });

  test.each([
    ['title', 'Notlar', 'Some notes'],
    ['notes', 'Başlık', 'A title'],
  ])('rejects the entry when %s is empty and does not submit (FR-M5-02)', (_missing, label, value) => {
    const onSubmit = renderForm();

    fill(label, value);
    fireEvent.click(screen.getByRole('button', { name: 'Kaydı ekle' }));

    expect(screen.getByRole('alert').textContent).toBe('Başlık ve not zorunludur.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('blank spaces do not count as a title', () => {
    const onSubmit = renderForm();

    fill('Başlık', '   ');
    fill('Notlar', 'Some notes');
    fireEvent.click(screen.getByRole('button', { name: 'Kaydı ekle' }));

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('submits the trimmed entry and clears the new-entry form', async () => {
    const onSubmit = renderForm();

    fill('Tarih', '2026-12-02');
    fill('Tür', 'assessment');
    fill('Gelişim alanı', ' Motor ');
    fill('Başlık', ' Balance test ');
    fill('Notlar', ' Stood on one foot for 5 seconds. ');
    fireEvent.click(screen.getByRole('button', { name: 'Kaydı ekle' }));

    await waitFor(() => expect(screen.getByLabelText('Başlık').value).toBe(''));
    expect(onSubmit).toHaveBeenCalledWith({
      entryDate: '2026-12-02',
      entryType: 'assessment',
      developmentArea: 'Motor',
      title: 'Balance test',
      notes: 'Stood on one foot for 5 seconds.',
    });
  });

  test('starts with the values of the entry being edited', () => {
    renderForm({
      initialEntry: {
        entryDate: '2026-11-30',
        entryType: 'session',
        developmentArea: 'Language',
        title: 'Speech session',
        notes: 'Old notes',
      },
    });

    expect(screen.getByLabelText('Tarih').value).toBe('2026-11-30');
    expect(screen.getByLabelText('Tür').value).toBe('session');
    expect(screen.getByLabelText('Başlık').value).toBe('Speech session');
    expect(screen.getByLabelText('Notlar').value).toBe('Old notes');
  });

  test('shows a message when the server rejects the entry', async () => {
    renderForm({ onSubmit: vi.fn(() => Promise.reject(new ApiError(403, 'No access'))) });

    fill('Başlık', 'A title');
    fill('Notlar', 'Some notes');
    fireEvent.click(screen.getByRole('button', { name: 'Kaydı ekle' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Bu işlem için iznin yok.');
    expect(screen.getByLabelText('Başlık').value).toBe('A title');
  });
});
