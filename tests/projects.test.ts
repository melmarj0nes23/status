import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverProjectsFromHtml } from '../worker/projects.ts';

test('discoverProjectsFromHtml extracts all project domains and ignores social/nav links', () => {
  const html = `
    <html>
      <body>
        <a href="https://audits.bettergov.ph/">Public Audits <span class="sr-only">(opens in a new tab)</span></a>
        <a href="https://salaries.bettergov.ph/dashboard">Salaries (opens in a new tab)</a>
        <a href="https://custom-civic-tool.ph/">Custom Civic Tool</a>
        <a href="https://github.com/bettergovph/bettergov">GitHub</a>
        <a href="https://about.bettergov.ph/projects/">Projects</a>
        <a href="https://about.bettergov.ph/team/">Team</a>
        <a href="mailto:hello@bettergov.ph">Email</a>
      </body>
    </html>
  `;

  const projects = discoverProjectsFromHtml(html);
  assert.equal(projects.length, 3);
  assert.equal(projects[0].url, 'https://audits.bettergov.ph');
  assert.equal(projects[0].name, 'Public Audits');
  assert.equal(projects[1].url, 'https://salaries.bettergov.ph/dashboard');
  assert.equal(projects[1].name, 'Salaries');
  assert.equal(projects[2].url, 'https://custom-civic-tool.ph');
  assert.equal(projects[2].name, 'Custom Civic Tool');
});
