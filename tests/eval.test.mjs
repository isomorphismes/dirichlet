import test from "node:test";
import assert from "node:assert/strict";
import {CHARACTERS, characterValue, chi4, isPrime, geometric, local, partial, finiteProduct, evaluate} from "../web/eval.mjs";

const near = (z, x, tolerance = 1e-10) => {
  assert.ok(Math.hypot(z[0] - x[0], z[1] - x[1]) < tolerance, [z,x].join(" | "));
};
test("modulo-four character and primes", () => {
  assert.deepEqual([1,2,3,4,5,7].map(chi4), [1,0,-1,0,1,-1]);
  assert.equal(isPrime(2), true);
  assert.equal(isPrime(3), true);
  assert.equal(isPrime(9), false);
});
test("finite geometric N=4 regular at q=1, roots at -1, ±i", () => {
  near(geometric(0, [1,0]), [0,0]);
  near(geometric(1, [1,0]), [1,0]);
  near(geometric(4, [1,0]), [4,0]);
  near(geometric(4, [-1,0]), [0,0]);
  near(geometric(4, [0,1]), [0,0]);
  near(geometric(4, [0,-1]), [0,0]);
  const q = [0.25,0.4], g = geometric(9,q);
  const multiply = (a,b) => [a[0]*b[0]-a[1]*b[1], a[0]*b[1]+a[1]*b[0]];
  const power = Array.from({length:9}).reduce(acc => multiply(acc,q), [1,0]);
  near(multiply([1-q[0],-q[1]],g), [1-power[0],-power[1]]);
});
test("distinct finite chi4 Dirichlet sum, local factor and Euler product", () => {
  near(local(3,[2,0]), [0.9,0]);
  near(local(2,[2,0]), [1,0]);
  near(partial(3,[2,0]), [8/9,0]);
  near(finiteProduct(3,[2,0]), [0.9,0]);
  near(finiteProduct(5,[2,0]), [0.9375,0]);
  assert.ok(Math.abs(partial(127,[2,0])[0] - 0.91596559417721901505) < 1e-4);
  near(evaluate(0,4,3,[1,0]), [4,0]);
  near(evaluate(1,4,3,[2,0]), [0.9,0]);
});
test("fail closed for invalid cutoffs or local composites", () => {
  assert.throws(() => geometric(33,[1,0]), RangeError);
  assert.throws(() => partial(128,[2,0]), RangeError);
  assert.throws(() => finiteProduct(32,[2,0]), RangeError);
  assert.throws(() => local(9,[2,0]), RangeError);
});

test("all character tables: normalization, unit support and multiplication", () => {
  const gcd=(a,b)=>b===0?a:gcd(b,a%b);
  const multiply=(x,y)=>[x[0]*y[0]-x[1]*y[1],x[0]*y[1]+x[1]*y[0]];
  assert.equal(CHARACTERS.length,7);
  for (const [id,{modulus}] of CHARACTERS.entries()) {
    assert.deepEqual(characterValue(id,1),[1,0]);
    for (let a=0;a<modulus;a++) {
      const c=characterValue(id,a);
      assert.deepEqual(c,characterValue(id,a+3*modulus));
      assert.equal(c[0]*c[0]+c[1]*c[1],gcd(a,modulus)===1?1:0);
      for (let b=0;b<modulus;b++) {
        const actual=characterValue(id,a*b),expected=multiply(c,characterValue(id,b));
        assert.ok(actual[0]===expected[0] && actual[1]===expected[1],
          "character "+id+" residues "+a+", "+b);
      }
    }
  }
});
test("quartic conjugates and distinct principal characters", () => {
  assert.deepEqual(characterValue(2,2),[0,1]);
  assert.deepEqual(characterValue(3,2),[0,-1]);
  assert.deepEqual(characterValue(4,7),[1,0]);
  assert.deepEqual(characterValue(5,3),[1,0]);
  assert.deepEqual(characterValue(6,2),[1,0]);
  near(local(2,[2,0],2),[16/17,4/17]);
  near(partial(3,[2,0],6),[1+1/4+1/9,0]);
  near(evaluate(1,0,2,[2,0],2),[16/17,4/17]);
  assert.throws(()=>characterValue(7,1),RangeError);
  assert.throws(()=>characterValue(0,-1),RangeError);
  assert.throws(()=>partial(0,[2,0],7),RangeError);
  assert.throws(()=>finiteProduct(0,[2,0],7),RangeError);
  assert.throws(()=>local(2,[2,0],7),RangeError);
});

test("point probe follows quartic selector changes at the same point", async t => {
  // Run the real page handlers without a GL context. The browser parity
  // grid checks both quartics separately at p=2 and s=2 in the shader.
  const controls = new Map();
  function getElementById(id) {
    if (!controls.has(id)) controls.set(id, new EventTarget());
    return controls.get(id);
  }
  getElementById("portrait").getContext = () => null;
  getElementById("prime").value = "3";
  getElementById("prime").options = [{value:"2"}];
  getElementById("character").options = ["2","3","7"].map(value => ({value}));
  getElementById("generated-index").replaceChildren = fragment => {
    getElementById("generated-index").options = fragment.options;
  };
  const globals = {
    document: {
      getElementById,
      createElement: () => ({}),
      createDocumentFragment: () => ({
        options: [], appendChild(option) { this.options.push(option); }
      })
    },
    location: {search:"?model=1&prime=2&character=2"},
    window: new EventTarget()
  };
  for (const [name, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable:true});
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior);
      else delete globalThis[name];
    });
  }
  await import("../web/app.mjs");
  function select(id, value, event="change") {
    const input = getElementById(id);
    input.value = String(value);
    input.dispatchEvent(new Event(event));
  }
  function check(sign, real, imag, symbol = sign > 0 ? "χ₅⁺" : "χ₅⁻") {
    assert.ok(getElementById("formula").textContent.includes(symbol));
    const lines = getElementById("probe").textContent.split("\n");
    assert.equal(lines[0], "s = 2 + 0i");
    const match = /^f = ([\d.]+) ([+−]) ([\d.]+)i$/.exec(lines[1]);
    assert.ok(match, lines[1]);
    near([Number(match[1]), (match[2] === "−" ? -1 : 1)*Number(match[3])],
         [real, sign*imag], 1e-7);
  }
  check(1, 16/17, 4/17);
  select("character", 3);
  check(-1, 16/17, 4/17);
  for (const mode of [2,3]) {
    select("model", mode);
    select("cutoff", 2, "input");
    for (const sign of [-1,1]) {
      select("character", sign < 0 ? 3 : 2);
      check(sign, ...(mode === 2 ? [1,1/4] : [16/17,4/17]));
    }
  }
  // The generated catalogue uses its own indices for the same conjugates.
  select("character", 7);
  select("generated-modulus", 5);
  assert.deepEqual(getElementById("generated-index").options.map(o=>o.value),
                   ["0","1","2","3"]);
  for (const mode of [1,2,3]) {
    select("model", mode);
    select("cutoff", 2, "input");
    for (const [index,sign] of [[1,1],[3,-1],[1,1]]) {
      select("generated-index", index);
      const [real,imag] = mode === 2 ? [1,1/4] : [16/17,4/17];
      check(sign, real, imag, "χ(5,"+index+")");
    }
  }
});
