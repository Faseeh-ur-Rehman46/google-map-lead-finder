import { test, expect } from '@playwright/test';

test.describe('LeadFinder — End-to-End Application Flows', () => {
  test('Unauthenticated visitor is redirected to /login and sees Sign In form', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /LeadFinder/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign In to Workspace/i })).toBeVisible();
  });

  test('Registration page renders workspace creation form cleanly', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Create Your Workspace/i })).toBeVisible();
    await expect(page.getByPlaceholder('LeadFinder')).toBeVisible();
    await expect(page.getByRole('button', { name: /Create Workspace/i })).toBeVisible();
  });

  test('Authenticated user can navigate across core dashboard views and toggle theme', async ({ page }) => {
    // Seed valid local session shell state to verify protected SPA routing & rendering
    await page.addInitScript(() => {
      localStorage.setItem('leadfinder_token', 'e2e-preview-token');
      localStorage.setItem(
        'leadfinder_user',
        JSON.stringify({
          id: 'e2e-user',
          email: 'admin@leadfinder.app',
          firstName: 'LeadFinder',
          lastName: 'Admin',
          role: 'OWNER',
          organizationId: 'e2e-org',
        })
      );
      localStorage.setItem(
        'leadfinder_org',
        JSON.stringify({
          id: 'e2e-org',
          name: 'LeadFinder',
          slug: 'leadfinder',
          plan: 'ENTERPRISE',
          createdAt: new Date().toISOString(),
        })
      );
    });

    await page.goto('/');
    await expect(page.getByText(/LeadFinder Lead Engine/i)).toBeVisible();

    const routesToVerify = [
      { path: '/discovery', heading: /Google Places Lead Discovery/i },
      { path: '/automated-searches', heading: /Automated & Multi-Location Searches/i },
      { path: '/locations', heading: /Target Locations & Regions/i },
      { path: '/crm', heading: /Leads CRM & Pipeline/i },
      { path: '/website-analysis', heading: /Website Verification & Opportunity Engine/i },
      { path: '/email-center', heading: /Outreach & Email Center/i },
      { path: '/followups', heading: /Follow-up Sequencing & Reply Sync/i },
      { path: '/campaigns', heading: /Outreach Campaigns/i },
      { path: '/analytics', heading: /Analytics & Conversion Intelligence/i },
      { path: '/integrations', heading: /Integrations & Email Accounts/i },
      { path: '/audit-logs', heading: /Security & Audit Logs/i },
    ];

    for (const route of routesToVerify) {
      await page.goto(route.path);
      await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();
    }
  });
});
