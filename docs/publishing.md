# Publishing the preview

The repository has two separate branches. Keep application changes on `main`. The `gh-pages` branch contains only the generated website. It has no dependency on a server or a build step at request time.

## Updating the site

For automatic deployment from `main`, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. Run **Web and materials** once from the Actions tab. Subsequent pushes to main run validation, Node tests and Playwright before deploying the Pages artifact. Pull requests cannot deploy.

With **Deploy from a branch** selected, Pages serves the root of `gh-pages`. The verification workflow leaves that snapshot alone. To refresh it manually, use a clean checkout of main. Run the tests and build, then copy only the contents of `_site/`, including `.nojekyll`, to a clean worktree for `gh-pages`. Review the diff before committing it and pushing that branch. Keep the Git worktree metadata intact.

## Platform checks

The iOS workflow builds the App scheme for a generic iOS Simulator target. It runs on application, dependency and iOS changes and can be dispatched manually. No signing certificate or provisioning profile is stored in this repository. The simulator build does not publish an application.

The website uses relative paths. For a different repository name, change the public links in README and the viewer, the test prefix in Playwright configuration, and the explicit output folder in the clone instructions.
