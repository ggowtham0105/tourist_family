import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formatINR, haversineKm } from '../utils/geo';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/LoginPage';

describe('YatraVerse Frontend Utilities & Core Pages', () => {
  it('formats INR amounts deterministically', () => {
    expect(formatINR(4650)).toBe('₹4,650');
    expect(formatINR(null)).toBe('₹0');
  });

  it('computes accurate Haversine distance between Chennai and Madurai', () => {
    const km = haversineKm(13.0827, 80.2707, 9.9252, 78.1198);
    expect(km).toBeGreaterThan(400);
    expect(km).toBeLessThan(460);
  });

  it('renders LoginPage with Sign In and Create Account tabs', () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '{}' }));
    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <LoginPage />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Welcome Back to YatraVerse AI')).toBeTruthy();
    expect(screen.getByText('Create Account')).toBeTruthy();
  });
});

