"""Build the plotted risk grids from a checkout of the paper's dimension-free-rmt code.
Run python risk.py PATH_TO_CHECKOUT with NumPy. No simulated observations are used.
"""
import json
import sys
from pathlib import Path

import numpy as np

data = Path(sys.argv[1]) / 'experiments' / 'numerical-validation'
reference = np.load(data / 'ridge-filters/data/theory.npz')
edges = np.load(data / 'ridge-filters/edges.npz')
out = Path(__file__).resolve().parents[2] / 'assets/js/spectral-risk.json'
d = int(reference['d'])
q = reference['q']
assert d == 2**24 and np.array_equal(q, [16, 24]) and reference['tau'] == 0.01


def population(law, p):
    # Same quadrature as shared/covariance.py, including the full finite tail.
    def sigma(j):
        if law == 'power':
            return j ** (-1 - p)
        return 1 / (j * (1 + np.log(j)) ** (1 + p))

    j = np.arange(1., 4097.)
    bounds = np.linspace(np.log(4096.5), np.log(d + .5), 13)
    x, w = np.polynomial.legendre.leggauss(16)
    nodes = np.exp((bounds[:-1,None] + bounds[1:,None] + np.diff(bounds)[:,None]*x)/2)
    weights = nodes * np.diff(bounds)[:,None] * w/2
    s = sigma(np.r_[j, nodes.ravel()])
    # Normalized Poisson source, beta = Sigma^(1/2) theta_q.
    theta = np.cumprod(np.vstack([np.ones(len(q)), q / j[:200,None]]), axis=0)
    theta /= np.linalg.norm(theta, axis=0)
    return s, np.r_[np.ones(j.size), weights.ravel()], theta


def ridge(n, edge, s, weights, theta):
    # Proposition 4, k = 1. Invert the population map on its stable branch.
    # kappa = -omega(-lambda), with lambda / kappa_n between -0.6 and 2.
    c = np.arange(-30, 101) / 50
    lower, upper = 0., 1.
    for _ in range(60):
        m = (lower + upper)/2
        if np.sum(weights * (s/(s+m))**2) > n:
            lower = m
        else:
            upper = m
    lo = np.full((len(c), 1), upper)
    hi = np.full_like(lo, np.sum(s*weights)/n + 2*edge)
    for _ in range(45):
        k = (lo + hi)/2
        lam = k * (1 - np.sum(weights*s/(k+s), axis=1, keepdims=True)/n)
        below = lam < edge*c[:,None]
        lo, hi = np.where(below, k, lo), np.where(below, hi, k)
    slope = 1/(1 - np.sum(weights * (s/(k+s))**2, axis=1)/n)
    v = (slope - 1)*reference['tau']**2
    src = s[:len(theta)]
    b = slope[:,None] * ((src*k/(src+k))**2 @ (theta**2))
    return v, b


def pack(v, b):
    assert np.all(v >= 0) and np.all(b > 0)
    return [[float(f'{x:.9g}') for x in a] for a in (v, *b.T)]


result = {}
for law in ['power', 'critical']:
    for p in [0.2, 0.05]:
        case = f'{law}_{p}'
        pop = population(law, p)
        for n in [64, 128, 192, 256, 384, 512]:
            i = np.flatnonzero(reference['n'] == n)[0]
            edge = edges[case][i]
            v, b = ridge(n, edge, *pop)
            # Check each of the six penalties used in Figure 7.
            original = reference[case][i,:,0]
            idx = np.rint(reference['c']*50).astype(int) + 30
            np.testing.assert_allclose(v[idx], original[:,0,0]*1e-4, rtol=1e-7)
            np.testing.assert_allclose(b[idx], original[:,1,:], rtol=1e-7)
            # Figure 8 stores the deterministic integrals of Proposition 5.
            flow = np.load(data / f'gradient-flow/theory/{case}_n{n}.npz')
            np.testing.assert_allclose(flow['s'], np.linspace(0, 2, 91)**2)
            np.testing.assert_array_equal(flow['q'], q)
            vf, bf, rf, _ = flow['values'].transpose(1,0,2)
            np.testing.assert_allclose(vf + bf, rf)
            np.testing.assert_allclose(vf[:,0], vf[:,1])
            np.testing.assert_allclose(flow['infinity'][2], v[30]+b[30], rtol=.002)
            result[f'{case}_{n}'] = dict(edge=edge, tail=float(flow['tail']),
                ridge=pack(v,b), flow=pack(vf[:,0],bf))
out.write_text(json.dumps(result, separators=(',',':'), allow_nan=False)+'\n')
print(len(result), 'cases validated')
