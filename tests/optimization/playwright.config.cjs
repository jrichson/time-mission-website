module.exports = {
    testDir: __dirname,
    testMatch: ['passive.spec.cjs', 'receiver.spec.cjs'],
    projects: ['chromium', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
    use: { viewport: { width: 390, height: 844 }, serviceWorkers: 'block', trace: 'off' },
};
