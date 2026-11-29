# Distributing the Weaver extension

This page lists the ways to get the Weaver VS Code extension to other people, what each one needs, and which ones work today.

| Channel | Status | Needs |
|---|---|---|
| VSIX file | Works today | A built `.vsix` file |
| GitHub Release | Works from the first tag | A `v*` tag that matches the extension version |
| VS Code Marketplace | Pre-release available | VS Code; select the pre-release version |
| Open VSX | Planned | An Open VSX publisher account and token |

Install the Marketplace pre-release or use the VSIX file from a GitHub Release.

## VSIX file (works today)

1. Build it from a checkout, or download the `weaver-vsix` artifact of a CI run on `main`:

   ```bash
   npm ci
   npm run package        # writes dist/weaver-<version>.vsix
   ```

2. Install it. The path is relative to the folder the command runs in, so run it from the repository root and include `dist/`:

   ```bash
   code --install-extension dist/weaver-0.1.5.vsix
   ```

   A path such as `weaver-0.1.5.vsix` without `dist/` fails with `ENOENT`. In the VS Code UI, use Extensions view → `…` → `Install from VSIX…` instead.

3. Check that the extension ID `ebrain-lab.weaver` is listed, then run `Weaver: Open Requirement View` from the command palette.

Send the same file to anyone who should try it. They need VS Code 1.90 or later.

The repository is licensed under MIT (`LICENSE`), and the VSIX includes it.

## GitHub Release

Pushing a tag builds the VSIX and the `weaver` command-line tool in CI and attaches both to a GitHub Release (`.github/workflows/release.yml`). `weaver.js` is one file that runs with Node 20 or later (`node weaver.js --help`); the workflow runs it once before it is attached. The tool is not part of the VSIX. Releases are marked as pre-releases while the version is `0.0.x`.

1. Bump the version in `apps/vscode-extension/package.json` (and the lock file): `npm version <version> -w @ebrain-lab/weaver-vscode-extension --no-git-tag-version`.
2. Write the notes of the release in `docs/releases/<version>.md`, with the links to the guides that point to the tag (`blob/v<version>/...`). A test fails when the file for the extension's version is missing, or when a link of it points to a file that is not in the repository.
3. Merge the bump and the notes to `main`.
4. **Test the build before tagging.** Run `npm run package` on `main` to make `dist/weaver-<version>.vsix`, install it with **Install from VSIX…**, and try the changes of the release. Tag only after it is confirmed. A tag that has made a release is not moved: a fix after a release goes into the next version, because VS Code does not offer the same version again to someone who installed it.
5. Tag and push. The tag must be `v` plus the extension version, or the workflow fails before building:

   ```bash
   git tag v0.1.19
   git push origin v0.1.19
   ```

6. The workflow makes the release. It is an official release, with the notes file as its text, and it carries the VSIX and `weaver.js`. A version with a suffix, such as `0.1.20-rc.1`, makes a pre-release instead. Without a notes file the notes are generated from the commits.
7. Open the repository's Releases page, download `weaver-<version>.vsix`, and install it as described above.

The same workflow runs the checks and tests first, so a broken build never reaches a release.

## VS Code Marketplace (pre-release)

The first publication, `0.1.27`, is a [Marketplace pre-release](https://marketplace.visualstudio.com/items?itemName=ebrain-lab.weaver). Search for `ebrAIn.lab Weaver` in VS Code and select the pre-release version to install it. The `ebrain-lab` publisher uses Trusted Publishing for owner `ebrAIn-Lab-3B`, repository `Weaver`, workflow `marketplace.yml`, with no environment. See [Microsoft's publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing). This workflow uses GitHub OIDC and needs no stored PAT.

After this workflow and the desired extension changes are merged, prepare and test a new release as above. The selected tag must contain the workflow and match the extension version. Run **Publish Marketplace pre-release** in GitHub Actions against that tag. It checks and builds the extension, packages a pre-release VSIX, and publishes it as `ebrain-lab.weaver`. Search for it in VS Code, opt into pre-releases, and install it to verify the listing. Record the workflow and installation evidence on TASK-022; do not claim completion from a successful build alone.

Marketplace versions use numeric `major.minor.patch` values, and a version used for a pre-release cannot also be used for a stable release. Pick a new version for each publication. Marketplace pre-release status is independent of the GitHub Release's pre-release flag. The existing tagged GitHub release VSIX is packaged separately and is not the Marketplace pre-release VSIX. Open VSX remains a separate follow-up.

## Open VSX (planned)

Open VSX serves VS Code-compatible editors that cannot use the Marketplace. It needs its own account and token, and publishes the same VSIX:

```bash
npx ovsx publish dist/weaver-<version>.vsix -p <token>
```

## Release checklist

- The linked requirement and tasks are verified, and CI is green on `main`.
- The version in `apps/vscode-extension/package.json` is new.
- The VSIX was installed once in a normal VS Code window, not only in the development host.
- The getting-started guide still matches the shipped behavior.
- Known gaps are listed in the release notes.

## Related

- [Getting started](getting-started.md)
- `TASK-012`: packaging, the first build of this pipeline
