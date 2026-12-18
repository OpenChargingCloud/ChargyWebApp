const path                 = require('path');
const webpack              = require('webpack');
const HtmlWebpackPlugin    = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CopyWebpackPlugin    = require('copy-webpack-plugin');
const MinimizerPlugin      = require('minimizer-webpack-plugin');
const packageJson          = require('./package.json');
const packageLock          = require('./package-lock.json');

const modeArgIndex = process.argv.indexOf('--mode');
const cliMode      = modeArgIndex >= 0 ? process.argv[modeArgIndex + 1] : undefined;
const mode         = process.env.NODE_ENV === 'production' ? 'production' : cliMode || 'development';

/**
 * The compile-time switches of a build.
 *
 * A live link document comes from outside and may name any URL at all, so the
 * application refuses plaintext transports (http://, ws://) and hosts on the
 * local network. A test bench needs those refusals lifted - but that decision
 * belongs to whoever builds the application, never to the document, and never
 * to a runtime setting a user could be talked into flipping.
 *
 * There are three kinds of build, and only one of them is relaxed: an ordinary
 * development build is exactly as strict as a production one - the rules follow
 * the switch, not the mode. What production adds is that it refuses to take the
 * switch at all: what is shipped can never speak plaintext, whatever asks.
 *
 * A development build takes it in any of these forms:
 *
 *     npm run start:testbench
 *     npm run bundle  -- --env insecureTransports --env privateNetworkTransports
 *     CHARGY_ALLOW_INSECURE_TRANSPORTS=1 npm run bundle
 */
// A switch can be asked for by an environment variable or, because exporting
// one into the right shell is its own source of mistakes, on the command line:
//
//     npm run start:testbench
//     npm run bundle -- --env insecureTransports
//
// webpack hands --env values only to a config that is a function; this one is
// an object, so they are read off the command line the same way --mode already
// is above.
const envArguments = process.argv.filter((argument, index) => process.argv[index - 1] === '--env');

const insecureTransportsRequested       = process.env.CHARGY_ALLOW_INSECURE_TRANSPORTS        === '1' ||
                                          envArguments.includes('insecureTransports');
const privateNetworkTransportsRequested = process.env.CHARGY_ALLOW_PRIVATE_NETWORK_TRANSPORTS === '1' ||
                                          envArguments.includes('privateNetworkTransports');

const standInVerificationServiceRequested = process.env.CHARGY_STANDIN_VERIFICATION_SERVICE      === '1' ||
                                          envArguments.includes('standInVerificationService');

const allowInsecureTransports           = mode !== 'production' && insecureTransportsRequested;
const allowPrivateNetworkTransports     = mode !== 'production' && privateNetworkTransportsRequested;
// Not a relaxed rule but an added one: the public key of a stand-in service, and the path
// the dev server proxies to it. A production build carries no service configuration at all.
const standInVerificationService        = mode !== 'production' && standInVerificationServiceRequested;

for (const [ name, requested, allowed ] of [
  [ 'insecureTransports',       insecureTransportsRequested,       allowInsecureTransports       ],
  [ 'privateNetworkTransports', privateNetworkTransportsRequested, allowPrivateNetworkTransports ]
]) {
  if (allowed)
    console.warn(`\n  !!  ${name}: this build weakens a transport rule. Do not deploy it.  !!\n`);
  else if (requested)
    console.warn(`\n  !!  ${name} ignored: a production build never allows this.  !!\n`);
}

if (standInVerificationService)
  console.warn('\n  !!  standInVerificationService: this build pins a PUBLIC TEST KEY as a verification\n' +
               '  !!  service and talks to a stand-in on 127.0.0.1:1609. Do not deploy it.  !!\n');
else if (standInVerificationServiceRequested)
  console.warn('\n  !!  standInVerificationService ignored: a production build never carries one.  !!\n');

/**
 * The schemes the page may connect to at all, enforced by the BROWSER through
 * the Content-Security-Policy of index.html - a second gate, in front of every
 * rule the application applies itself.
 *
 * It has to follow the switch: a build that allows plaintext transports but
 * whose CSP still pins https would let the application decide to poll and the
 * browser refuse it, which looks exactly like a bug and is diagnosable only in
 * the console. The host decision stays with the application; only the scheme
 * list moves with the build.
 */
const liveLinkConnectSrc = [ "'self'", 'https:', 'wss:' ].
                             concat(allowInsecureTransports ? [ 'http:', 'ws:' ] : []).
                             join(' ');

/**
 * Production builds enforce a strict script-src without 'unsafe-inline' or
 * 'unsafe-eval'. Development builds keep 'unsafe-eval' for webpack tooling.
 */
const scriptSrc = mode === 'production'
  ? "'self'"
  : "'self' 'unsafe-eval'";

const extractSHA512Hex = integrity =>
  typeof integrity === 'string' && integrity.startsWith('sha512-')
    ? Buffer.from(integrity.substring('sha512-'.length), 'base64').toString('hex')
    : '';

const chargyGuiPackageName   = '@open-charging-cloud/chargy-gui';
const chargyGuiPackage       = packageLock.packages?.[`node_modules/${chargyGuiPackageName}`];
const chargyGuiSHA512        = extractSHA512Hex(chargyGuiPackage?.integrity);

const chargyCorePackageName  = '@open-charging-cloud/chargy-core';
const chargyCorePackage      = packageLock.packages?.[`node_modules/${chargyCorePackageName}`]
                            ?? packageLock.packages?.[`node_modules/${chargyGuiPackageName}/node_modules/${chargyCorePackageName}`];
const chargyCoreSHA512       = extractSHA512Hex(chargyCorePackage?.integrity);

// What a verification report says about the build that produced it. Both are claims of this
// build, so both are taken from what is really installed or really passed in, never guessed:
// the chargy-gui version from the package that is actually bundled - package.json only names
// a range - and the commit from the environment of the build, because nothing in the sources
// can know it. A build that was not told a commit states none; see src/ts/applicationIdentity.ts.
const chargyGuiVersion       = (() => {
  try { return require(`${chargyGuiPackageName}/package.json`).version ?? null; }
  catch { return null; }
})();

const rawCommit              = process.env.CHARGY_COMMIT?.trim().toLowerCase() ?? '';
const buildCommit            = /^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(rawCommit) ? rawCommit : null;

if (rawCommit !== '' && buildCommit === null)
  console.warn(`CHARGY_COMMIT is not a full commit hash and is ignored: ${rawCommit}`);

const pickVersionMap = (source, names) =>
  Object.fromEntries(
    names
      .filter(name => typeof source?.[name] === 'string')
      .map(name => [ name, source[name] ])
  );

// Inject only the version metadata displayed on the About screen at build time,
// avoiding an extra runtime fetch and keeping the full package.json out of build/.
const aboutPackageMetadata = {
  version: packageJson.version,
  dependencies: pickVersionMap(packageJson.dependencies, [
    '@fortawesome/fontawesome-free',
    '@open-charging-cloud/totp',
    '@vanaheimr/cose',
    '@vanaheimr/metrological-cbor',
    '@noble/hashes',
    'uuid',
    'path-browserify',
    'stream-browserify',
    'stream-http',
    'url',
    'vm-browserify',
    'buffer',
    'leaflet',
    'leaflet.awesome-markers',
    'chart.js',
    'decimal.js'
  ]),
  devDependencies: pickVersionMap(packageJson.devDependencies, [
    'sass',
    'typescript',
    'webpack'
  ])
};

/**
 * pdfjs-dist 6.2.108 uses private fields inside dynamic WASM imports. Terser
 * 5.50.0 renames their declarations inconsistently and produces
 * "Private field '#wasmUrl' must be declared in an enclosing class".
 * Keep only the PDF worker unminified until its minified production chunk
 * passes `node --check`; named chunk IDs keep this matcher stable in production.
 */
const pdfWorkerAssetPattern = /pdf[_-]worker/i;

const sourceMapModuleName = info => {
  let resourcePath = (info.resourcePath || info.absoluteResourcePath || '').replace(/\\/g, '/');

  resourcePath = resourcePath
    .replace(/^ignored\|.*\/node_modules\//, 'ignored|node_modules/')
    .replace(/^.*\/node_modules\//, 'node_modules/')
    .replace(/^\.\//, '');

  return `webpack://chargytransparenzsoftware/${resourcePath}`;
};

module.exports = {
  mode,
  entry:   './src/ts/chargyApp.ts',
  target:  'web',
  //devtool: "eval-source-map",  // Do not use in production!
  devtool: mode === 'production' ? false : 'source-map',
  ignoreWarnings: [
    warning =>
      warning.module?.resource?.includes(`${path.sep}node_modules${path.sep}file-type${path.sep}source${path.sep}index.js`) &&
      warning.message.includes('Critical dependency: the request of a dependency is an expression')
  ],
  optimization: {
    chunkIds: 'named',
    minimizer: [
      new MinimizerPlugin({
        exclude: pdfWorkerAssetPattern
      })
    ]
  },
  resolve: {
    extensions: [".ts", ".js"],
    fallback: {
      "fs":           false,
      "original-fs":  false,
      "path":         require.resolve("path-browserify"),
      "http":         require.resolve("stream-http"),
      "url":          require.resolve("url/"),
      "stream":       require.resolve("stream-browserify"),
      "vm":           require.resolve("vm-browserify"),
      "buffer":       require.resolve("buffer/"),
      "node:buffer":  require.resolve("buffer/")
    }
  },
  module: {
    rules: [
      {
        test: /trusted-public-keys\.jsonl$/,
        type: 'asset/source',
        use: [path.resolve(__dirname, 'build-tools/trustedPublicKeysLoader.cjs')]
      },
      {
        test: /\.js$/,
        enforce: 'pre',
        include: [
          path.resolve(__dirname, 'node_modules/@open-charging-cloud/chargy-gui'),
          path.resolve(__dirname, 'node_modules/@open-charging-cloud/chargy-core')
        ],
        use: ['source-map-loader']
      },
      {
        test: /\.ts$/,
        include: path.resolve(__dirname, 'src/ts'),
        use: [{
          loader: 'ts-loader',
          options: {
            compilerOptions: {
              // tsconfig.json sets "noEmit": true to keep direct 'tsc' runs
              // from littering src/ts with .js files — but ts-loader itself
              // must emit, so override it here.
              noEmit: false
            }
          }
        }]
      },
      {
        // Only .scss files are included, that are included in a .ts file
        // e.g. "import './chargy.scss'" within chargyApp.ts
        test: /\.scss$/,
        use: [
          MiniCssExtractPlugin.loader,
          'css-loader',
          'sass-loader'
        ]
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      },
      {
        test: /\.(woff|woff2|eot|ttf|otf|svg)$/,
        type: 'asset/resource',
        generator: {
          filename: 'assets/fonts/[name][ext][query]' // Path and naming of your fonts
        }
      },
      {
        test: /\.(png|jpe?g|gif)$/i,
        type: 'asset/resource',
        generator: {
          // Keep original filename and extension
          filename: 'images/[name][ext]'
        }
      }
    ]
  },
  output: {
    path:                          path.resolve(__dirname, 'build'),
    filename:                      mode === 'production'
                                     ? 'chargyWebApp-bundle.[contenthash:12].js'
                                     : 'chargyWebApp-bundle.js',
    chunkFilename:                 mode === 'production'
                                     ? '[name].[contenthash:12].chargyWebApp-bundle.js'
                                     : '[name].chargyWebApp-bundle.js',
    // Remove stale chunks from earlier builds.
    clean:                         true,
    devtoolModuleFilenameTemplate: sourceMapModuleName
  },
  plugins: [
    new webpack.DefinePlugin({
      __CHARGY_GUI_SHA512__:                       JSON.stringify(chargyGuiSHA512),
      __CHARGY_CORE_SHA512__:                      JSON.stringify(chargyCoreSHA512),
      __CHARGY_PACKAGE_METADATA__:                 JSON.stringify(aboutPackageMetadata),
      __CHARGY_COMMIT__:                           JSON.stringify(buildCommit),
      __CHARGY_GUI_VERSION__:                      JSON.stringify(chargyGuiVersion),
      __CHARGY_ALLOW_INSECURE_TRANSPORTS__:        JSON.stringify(allowInsecureTransports),
      __CHARGY_ALLOW_PRIVATE_NETWORK_TRANSPORTS__: JSON.stringify(allowPrivateNetworkTransports),
      __CHARGY_STANDIN_VERIFICATION_SERVICE__:     JSON.stringify(standInVerificationService)
    }),
    new webpack.ProvidePlugin({
      Buffer: ['buffer', 'Buffer'],
    }),
    new HtmlWebpackPlugin({
      template:    'src/index.html',
      connectSrc:  liveLinkConnectSrc,
      scriptSrc
    }),
    new MiniCssExtractPlugin({
      filename:      mode === 'production' ? 'css/chargy.[contenthash:12].css' : 'css/chargy.css',
      chunkFilename: mode === 'production' ? 'css/[name].[contenthash:12].css' : 'css/[id].css'
    }),
    new CopyWebpackPlugin({
      patterns: [
        {
          from:    '*.css',
          to:       path.resolve(__dirname, 'build/css'),
          context: 'static/css'
        },
        {
          from:     path.resolve(__dirname, 'static/css/images'),
          to:       path.resolve(__dirname, 'build/css/images')
        },
        {
          from:     path.resolve(__dirname, 'static/images'),
          to:       path.resolve(__dirname, 'build/images')
        },
        {
          from:     path.resolve(__dirname, 'static/externalURLs.conf'),
          to:       path.resolve(__dirname, 'build/externalURLs.conf')
        }
      ]
    })
  ],
  devServer: {
    static: {
      directory: path.join(__dirname, 'static'),
    },
    port:  1608,
    hot:   true,
    // Only for a build that carries the stand-in: the page then talks to its own origin, so
    // neither the Content-Security-Policy nor a CORS rule has to be opened for a test tool.
    // Start the service itself with: node build-tools/standInVerificationService.mjs
    proxy: standInVerificationService
             ? [ { context: [ '/verification-service' ], target: 'http://127.0.0.1:1609',
                   pathRewrite: { '^/verification-service': '' } } ]
             : [],
    allowedHosts: ['.chargeit-mobility.com'],
    open:  true
  }
};
