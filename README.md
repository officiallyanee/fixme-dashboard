<!--

@license Apache-2.0

Copyright (c) 2026 The Stdlib Authors.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

   http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

-->

# Annotations

> Dashboard for source code annotations in [stdlib][stdlib].

The dashboard lists every `TODO`, `FIXME`, and `OPTIMIZE` comment in [stdlib][stdlib], along with the surrounding code, a link to its source, and the time since it was last changed.

<section class="usage">

## Usage

To install dependencies,

```bash
$ npm install
```

To scan a local [stdlib][stdlib] repository,

```bash
$ make extract STDLIB_DIR=/path/to/stdlib
```

If `STDLIB_DIR` is not set, the repository is expected at `./_stdlib`.

To view the dashboard,

```bash
$ make serve
```

and open <http://127.0.0.1:8080>.

</section>

<!-- /.usage -->

<section class="notes">

## Notes

-   Annotations having the same keyword and text are grouped into a single row. To list every annotation separately, select "List all".
-   Filters are stored in the URL. To share a filtered list, copy the address (e.g., `?tag=FIXME&area=BLAS`).
-   Ages are resolved using `git blame` and require the full [stdlib][stdlib] commit history. To speed up `git blame`, extraction writes a commit-graph file to the scanned repository (as `git gc` does). This does not change the repository's history or files.
-   Code is highlighted using [highlight.js][highlight-js], with colors matching the [stdlib][stdlib] API documentation.
-   The dashboard is rebuilt and deployed to GitHub Pages daily and on every push to `main`. To deploy a fork, set the GitHub Pages source to "GitHub Actions" in the repository settings.

</section>

<!-- /.notes -->

* * *

<section class="cli">

## CLI

<section class="usage">

### Usage

```text
Usage: extract [options] --root <path>

Options:

  -h, --help             Print this message.
  --root <path>          Path to a local stdlib repository.
  --out <path>           Output file. Default: ./public/data/annotations.json.
  --keywords <list>      Comma-separated keywords. Default: TODO,FIXME,OPTIMIZE.
  --no-age               Skip resolving annotation ages.
  --sha <sha>            Commit to use in source links.
  --ref <ref>            Branch or tag name to record.
  --commit-date <date>   Commit date to record.
```

</section>

<!-- /.usage -->

<section class="examples">

### Examples

```bash
$ node ./bin/extract --root /path/to/stdlib --keywords TODO,FIXME --no-age
```

</section>

<!-- /.examples -->

</section>

<!-- /.cli -->

* * *

## License

See [LICENSE][stdlib-license].

## Copyright

Copyright &copy; 2026. The Stdlib [Authors][stdlib-authors].

<!-- Section for all links. Make sure to keep an empty line after the `section` element and another before the `/section` close. -->

<section class="links">

[stdlib]: https://github.com/stdlib-js/stdlib

[highlight-js]: https://github.com/highlightjs/highlight.js

[stdlib-authors]: https://github.com/stdlib-js/stdlib/graphs/contributors

[stdlib-license]: https://raw.githubusercontent.com/stdlib-js/fixme-dashboard/main/LICENSE

</section>

<!-- /.links -->
