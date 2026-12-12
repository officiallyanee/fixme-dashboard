# www-annotations-proto

> Prototype source code annotation dashboard for [`stdlib`](https://github.com/stdlib-js/stdlib).

Stateless, zero-dependency prototype replacing the truncated markdown lists in `stdlib-js/stdlib#803` (`TODO`) and `stdlib-js/stdlib#804` (`FIXME`).

## Usage

Extract annotations from a local `stdlib` checkout and start the preview server:

```bash
make extract STDLIB_DIR=/path/to/stdlib
make serve
```

Then open <http://127.0.0.1:8080>.

Override keywords or output path:

```bash
node ./bin/extract --root ../../stdlib --keywords TODO,FIXME,OPTIMIZE --out ./public/data/annotations.json
```

## GitHub Pages Deployment

Pushing this repository to a GitHub fork and enabling **Pages -> Source: GitHub Actions** runs [`.github/workflows/deploy_static.yml`](.github/workflows/deploy_static.yml) without any custom org secrets. It checks out `stdlib-js/stdlib@develop` (full history without file contents, so that `git blame` can date each annotation), runs `./bin/extract`, and deploys `./public`.
