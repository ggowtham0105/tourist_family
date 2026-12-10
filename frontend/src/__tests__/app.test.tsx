import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { formatINR, haversineKm } from '../utils/geo';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { HomePage } from '../pages/HomePage';
import { InteractiveMapPage } from '../pages/InteractiveMapPage';
import { AboutPage } from '../pages/AboutPage';
import { DistrictDetailPage } from '../pages/DistrictDetailPage';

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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), text: async () => '{}' }));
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
    const logoImg = screen.getByAltText('YatraVerse AI logo') as HTMLImageElement;
    expect(logoImg.getAttribute('src')).toBe('/logo.png');
  });

  it('renders HomePage hero and error banner cleanly when API returns HTML instead of JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<!doctype html><html></html>',
      })
    );
    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <HomePage />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Discover India, One Journey at a Time.')).toBeTruthy();
    expect(await screen.findByText(/Backend API returned HTML instead of JSON/i)).toBeTruthy();
  });

  it('supports selecting multiple places and highlighting famous district places on InteractiveMapPage', async () => {
    const mockDests = [
      { id: 'd1', state_id: 's1', state_name: 'Uttar Pradesh', state_code: 'UP', district_name: 'Agra', name: 'Agra — Taj Mahal', slug: 'agra', summary: 'Taj Mahal', latitude: 27.1751, longitude: 78.0421, budget_tier: 'moderate', is_featured: true, is_trending: true, popularity_score: 99, verification_status: 'verified' },
      { id: 'd2', state_id: 's2', state_name: 'Tamil Nadu', state_code: 'TN', district_name: 'Madurai', name: 'Madurai Heritage Core', slug: 'madurai', summary: 'Meenakshi Temple', latitude: 9.9195, longitude: 78.1193, budget_tier: 'budget', is_featured: true, is_trending: true, popularity_score: 98, verification_status: 'verified' },
      { id: 'd3', state_id: 's3', state_name: 'Rajasthan', state_code: 'RJ', district_name: 'Jaipur', name: 'Jaipur — The Pink City', slug: 'jaipur', summary: 'Hawa Mahal & Amber Fort', latitude: 26.9124, longitude: 75.7873, budget_tier: 'moderate', is_featured: true, is_trending: true, popularity_score: 97, verification_status: 'verified' },
    ];
    const mockSpotlights = [
      {
        district_name: 'Jaipur',
        district_slug: 'jaipur',
        tagline: 'Royal forts & Pink City palaces',
        state_name: 'Rajasthan',
        state_code: 'RJ',
        latitude: 26.9124,
        longitude: 75.7873,
        aliases: [],
        famous_places: [
          {
            id: 'fp-hawa',
            name: 'Hawa Mahal',
            kind: 'attraction',
            subtitle: 'Famous attraction in Jaipur',
            description: 'Iconic five-story sandstone facade in Pink City.',
            district_name: 'Jaipur',
            state_name: 'Rajasthan',
            state_code: 'RJ',
            destination_slug: 'jaipur',
            latitude: 26.9239,
            longitude: 75.8267,
            popularity_score: 96,
            is_primary_famous: true,
          },
        ],
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const jsonResp = (payload: unknown) => ({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: async () => JSON.stringify(payload),
        });
        if (url.includes('/api/destinations')) return jsonResp({ total: 3, limit: 100, offset: 0, items: mockDests });
        if (url.includes('/api/districts/highlights')) return jsonResp(mockSpotlights);
        return jsonResp({});
      })
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <InteractiveMapPage />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Selected Route Stops (2)')).toBeTruthy();

    // Multi-select a 3rd place from the quick checklist
    fireEvent.click(screen.getByRole('button', { name: /Jaipur — The Pink City/i }));
    expect(await screen.findByText('Selected Route Stops (3)')).toBeTruthy();

    // Search district and highlight famous place
    const distInput = screen.getByLabelText('Search district famous places');
    fireEvent.change(distInput, { target: { value: 'Jaipur' } });
    fireEvent.click(screen.getByRole('button', { name: /Highlight District/i }));

    expect(await screen.findByText('Hawa Mahal')).toBeTruthy();
    expect(screen.getByText('★ Famous')).toBeTruthy();

    // Add highlighted famous attraction as 4th route stop
    const routeButtons = screen.getAllByRole('button', { name: /\+ Route/i });
    fireEvent.click(routeButtons[0]);
    await waitFor(() => {
      expect(screen.getByText('Selected Route Stops (4)')).toBeTruthy();
    });
  });

  it('renders AboutPage sections and privacy/terms policy anchors', () => {
    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Discover India. Create Memories. Travel Your Way.')).toBeTruthy();
    expect(screen.getByText('Privacy Policy')).toBeTruthy();
    expect(screen.getByText('Terms, Attributions & Contact')).toBeTruthy();
  });

  it('renders DistrictDetailPage famous places and breadcrumbs from API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () =>
          JSON.stringify([
            {
              district_name: 'Madurai',
              district_slug: 'madurai',
              local_name: 'மதுரை',
              tagline: 'Meenakshi Amman temple & Chola-Pandya heritage',
              state_name: 'Tamil Nadu',
              state_code: 'TN',
              latitude: 9.9195,
              longitude: 78.1193,
              aliases: [],
              famous_places: [
                {
                  id: 'm1',
                  name: 'Meenakshi Amman Temple',
                  kind: 'attraction',
                  subtitle: 'Famous attraction in Madurai',
                  description: 'Historic Dravidian temple complex.',
                  district_name: 'Madurai',
                  state_name: 'Tamil Nadu',
                  state_code: 'TN',
                  destination_slug: 'madurai-heritage-core',
                  latitude: 9.9195,
                  longitude: 78.1193,
                  popularity_score: 98,
                  is_primary_famous: true,
                },
              ],
            },
          ]),
      })
    );
    render(
      <MemoryRouter initialEntries={['/district/madurai']}>
        <Routes>
          <Route path="/district/:slug" element={<DistrictDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Meenakshi Amman Temple')).toBeTruthy();
    expect(screen.getByText(/Famous Places & Highlights/i)).toBeTruthy();
  });
});

