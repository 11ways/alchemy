const assert = require('assert'),
      http   = require('http'),
      v8     = require('v8'),
      vm     = require('vm');

describe('ClientSession', function() {

	let SessionTestController,
	    conduits = [],
	    sessions = [];

	before(function() {
		SessionTestController = Function.inherits('Alchemy.Controller', 'SessionTest');

		SessionTestController.setAction(function page(conduit) {
			sessions.push(conduit.getSession());
			conduits.push(new WeakRef(conduit));
			this.set('disable_hawkejs', true);
			this.render('static/conduit_body_test');
		});

		Router.add({
			name    : 'SessionTest#page',
			paths   : '/session/page',
			methods : ['get'],
		});
	});

	describe('#expectScene(scene_id, conduit)', function() {
		it('should not keep the request of a page nobody connects to', async function() {

			for (let i = 0; i < 5; i++) {
				assert.strictEqual(await requestWithoutCookies('/session/page'), 200);
			}

			assert.strictEqual(new Set(sessions).size, 5, 'Each visitor without cookies should get a new session');

			for (let session of sessions) {
				assert.strictEqual(Object.keys(session.expected).length, 1, 'The scene should still be expected');
			}

			await collectGarbage();

			let kept = conduits.filter(ref => ref.deref()).length;

			// The very last request can still be on the stack of the http parser
			assert.ok(kept <= 1, kept + ' of the 5 conduits are still in memory');
		});

		it('should forget the scene once it is destroyed', function() {
			let session = sessions[0],
			    [id] = Object.keys(session.expected);

			session.getScene(id).destroy();

			assert.strictEqual(session.getScene(id), undefined);
		});
	});
});

describe('Alchemy', function() {
	describe('#removeExpiredCacheEntries()', function() {
		it('should remove expired entries nobody asks for again', async function() {

			let short = alchemy.getCache('sweep_test_short', {max_age: 5}),
			    long = alchemy.getCache('sweep_test_long', {max_age: 60000}),
			    removed = [];

			short.on('removed', value => removed.push(value));
			long.on('removed', value => removed.push(value));

			short.set('a', 'expires');
			long.set('a', 'stays');

			await new Promise(resolve => setTimeout(resolve, 20));
			assert.deepStrictEqual(removed, []);

			alchemy.removeExpiredCacheEntries();
			assert.deepStrictEqual(removed, ['expires']);
			assert.strictEqual(long.get('a'), 'stays');
		});
	});
});

function requestWithoutCookies(path) {
	return new Promise((resolve, reject) => {
		http.get({host: '127.0.0.1', port: alchemy.settings.port, path, agent: false}, response => {
			response.resume();
			response.on('end', () => resolve(response.statusCode));
		}).on('error', reject);
	});
}

async function collectGarbage() {

	v8.setFlagsFromString('--expose_gc');
	let gc = vm.runInNewContext('gc');

	for (let i = 0; i < 5; i++) {
		await new Promise(resolve => setTimeout(resolve, 50));
		gc();
	}
}
