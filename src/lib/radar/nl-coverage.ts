/**
 * Precomputed Netherlands coverage for the relief hillshade (0 outside, 255 inside).
 * Distance fade of 14 km outside the Natural Earth 10m outline, so the
 * AHN-style hard border does not appear. Caribbean municipalities are omitted.
 * Stored as lossless PackBits RLE base64 (~78% smaller than raw base64).
 */
export const NL_COVERAGE_LON0 = 3.15;
export const NL_COVERAGE_LAT0 = 50.55;
export const NL_COVERAGE_STEP = 0.015;
export const NL_COVERAGE_WIDTH = 283;
export const NL_COVERAGE_HEIGHT = 213;

const NL_COVERAGE_RLE_B64 = [
  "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",
  "6vL4/o//FPr17+nc0MPH1OLq7ejg3tvU2+Lu/YP/C+3h39vQ2uj08+/l8Ij/Kvfm1MKwnqiws7WzsbW4t7WvqZ+dq7a/xszNzc7P",
  "0dff5+zn4dXIu7TH2u3K/wzw3sy5ppOAbVtINSIPvwAUCBstQFJkdoiaqrrH0NXb4eft8/j+hf8O/PLs5+Ld2NLNxcrT2+n3gP8H",
  "/vz37+HS5feC/wzx4eTp7O3t7u7v7uj0h/8g9ebYyLert8LM0dPRztPX1tLMw7etvs7a4unr7Ozt7vP7gP8I+Ove0MHF1+r9yP8N",
  "9+naybelkn9tWkc0IQ6/ACkBEyU3SFlqeomXo62zub/EytDW3OLn7fP9///47ePZz8rFwLzJ1d3m7vaG/wry4dzr+vr38Ojr9Yf/",
  "APaG/xn249PEtq6/ztrl7/Hu6/D09O/m282+x9rs/or/BvHi08PU5fbI/w304c67qpqJd2ZUQS8cCsAAJQgZKTpKWWd0f4mQlpyi",
  "qK2zub/Fy9Da5ejo3tTY3Nva1M3S3+z4iv8H8N/X3dzc6fWU/wjs2ce3tMfa7f6F/wr97uDRwtPl9/3284j/BfTk08jZ7Mj/Dfnn",
  "1MKvnYp3ZVI/LBkHwQAiChkoN0RRXGZudHl/hYuRl5yiqK66ydbg6O3x9fn59/Dq6PWM/wX+7ebo6/OE/wD9gP8B/vyI/wn47uXb",
  "0szF1+n7h/8I8+TVx9Tc397xif8E8+LQ3u/J/wzs2ca0oY57aFVDMB0KwgAWBhQhLThCSlFXXWNobnR6iJmqu8vb6vqi/wzz5N/i",
  "5efj3+Pi4uf3hv8G9e/o4tzg84j/CPfp2su+xdjq/Ij/BP7s5O/9yf8M8N3Kt6SRfmtYRTIfDMQAEwoVHicuNDpIWGd2g4+cqLjJ",
  "2ur7ov8N+ObVw8THycfDxcTK3O6J/wP++fb4if8H/O3e1dPd6/2J/wH6/cr/Df7r2MazoI57aFZDMB0LxgAQBBQmN0hYaHiImKaz",
  "v8zZ6fij/w3u3Mq5p6yzt7q+yNbk9Zv/A/nw8Pba/w3559TBrpyJdmNRPisZBsYADwsdMEJUZneImam5yNbi7/uj/w3z49LAvcDI",
  "z9XY2+Lr9/3/DfXj0L2qmIVyX006JxQCxgANECM2SFtugJOlt8nZ6fmj/w398eTb3t3b3OPr8vb5/f7/Dfrs3Mu5ppSBbltJNiMQ",
  "xgANAhUnOk1gcoWYqr3Q4/Wi/wn98+bl7vj8+/n5//+B/w705tjJu6yci3poVkMxHgzGAA0DFik8T2J1iJuuwNPm+Zv/Cv78+vj2",
  "8Onh4u/8//+G/w/w4NLEtqeZi3xsXEs6KBYExgAPARQnOUxfcYOVp7jI2Ofy/Jj/Cfry5tza2NTe6/j//4b/EPzt3s+/sKKUhXdp",
  "Wkw8LBwLyAAQDiAyRFZneIiYp7bEz9ni7PaX/wb35dTL2uf0//+H/xD669vMva6ej4ByY1VHOCobDMkAEwQWJzhIWGh3hpShq7W/",
  "ydPc5vD6k/8G+enaydLl9///h/8Q9+jZyrqrnI19bl9PQTMlFgjLAB8IGCg3R1ZkcX2HkZulr7nDzdfg5ujq7O7w8vT2+Pr8/oT/",
  "DP7y5djQ1t3f3+Xt9f2E/wL++PT7/w/s2se4qZmKe2tcTT4uHxEDzQA3BxYlNEFOWmRueIGLlZ+ps73Fx8rMztDS1NbY2tze4OLk",
  "5ujq6+jj2tjj7PL5/fz59fLu6ufm5fT//w7/8+HPvauaiHZkUT8tHQ3QACgEER8rNkBKVF5ocnuFj5mip6mrrbCytLa4ury+wMLE",
  "xsjKzM3KzuDw/Ij/AfXx//8P///969nHtKKPfGlXRDEeC9IAJQcSHSYwOkROWGJsdn+FiYuNj5GUnq25wsjNzs3LysS5usHI2uz9",
  "iv8A+v//D//58ejYxrShj3xpV0QxHgvUACIDDRchKjQ+SFJbY2hrbW9+j6Cvv87d5ers6+rn3M7X3uXs94v/APn9/xH07OXd1c7F",
  "t6iYh3VjUT8sGgjXABIHERskLjhARktPYnSHmay+z9/vg/8D8OLv+ov/Bf758uf0/fr/EfDh0snBurKroZWHeGhYRzUkEtoAEAEL",
  "FBwjKj1QY3WIm67B1Ob5hP8A+ov/CPbo4dzf5Orv+fn/GPjl08GvnpaPh31yZVdIOCgYBwACBAYGBALWAA0DFik7TmF0h5qsv9Ll",
  "+JL/BfTl3Ov2/P3/Hfrr2MazoI16bGRaT0I1JxgNFBsfIiQkIh8bFhELBdEADQEUJzpNYHKFmKu+0OP1kP8F/vDh2ez8/f8j+/Dk",
  "2Mq7q5mIdmNRQDYrHxMeKDA3PUBCQkA9ODMuKCAYDgcCzgAQEiQ3SVxugJKktcXS3efx+vyF/wv+/v39/Pn06NzO3fD7/yr46+Xg",
  "2MzBtaiai3trWkg3My4oKzdCS1RaXmBgXlpVUEtEOzIoJB8ZEQkBygAkCx0vQVNkdYWVo6+5w87X3N/h5Ofp7Orj4eDg39/e29fQ",
  "xc/h8/3/KuzZx7SpnpKFeGpbVFVTUEtEQE5aZW93fH9/fHdybWdfVUpFQTw0LSQbEAXIACQCEyQ1RVVkc4CLlqCqtLu+wcPGyczO",
  "zNPd4N7Wz8/LxsLP3O3+/f8w7tvItaOQfW9lam5yc3FtZ19bYnF+iZKZnZ2ZlI+Kg3luZmNeWFBIPjMoHRMNBwIBAcMAIgUVJTRC",
  "UF1ocnyGkJidoKOlqKuvvM/h9P757+3t6OPa5fL+/f84+OfWxLOglYp/g4eMkJGPioN5dn+Fk6Gttru7trGsppyRhISBe3NrYldL",
  "QDYwKSMgHx8eHRwYEw0FvQAWBBIgLTlETlljbXV8f4KFiIuesMLV5/qD/wL98/7+/zz369vNyMC4raKcoKSprq+tppyQj5qiprPD",
  "0NjY087JwLOko6Kelo+Fem9kWFJMRkA+Pj08PDk2MCkgFw8FvAAUChYhKzU/SVJZXmJkaXyOobTH2uz9//+F/z728e7q49zRxr65",
  "vcLGy87JwLOkpbO9xMfP4vP18Ovj1MPBwcC6sqmekod8dW9pY11cXFtbWldTTEQ7MikfEwe8ABUHEhwmLzY8QURTZXiKnK2+zdnk",
  "7vf9//+H/wv06eDb1trf5Ojs49OAwgbH1eHl6Ov4gP8h793b39/d1c3BtqqfmJGLhX97e3p5eXh1b2dfVkxCNiocDr0AHgILExof",
  "JzlLXG1+jp2qtsDL1drg5ev1///8+PHo7P3//xD//fj09/z///jo1tjf39vn94T/I+3z+P39+PDl2c7CurSuqKKcmZmYmJeWkouC",
  "eXBmWkw+MCITBb8AGQscLT5OXm17h5Kdp7G4vcPI097h4t/b3+/+//+F/wj15+Pt9Pv9+fiM/x398ebd19HLxb+4uLe2trW0rqad",
  "lIl8b2BSQzUmFwe/ABYOHi49S1hkb3mEjpWboaawu8HDxNPl9f//hf8E++7k7vqV/xv58+3n4dvW1tXV1NPRycC3rJ+QgnRlVkc2",
  "JhgLvwAVDBsoNUBLVmBqcnl+hI2Xn6Oxw9bo+///hv8A+Jz/GP749fTz8/Ly7eTbz8GypJWGdmZVSDstHxC/ABQFEh0oMj1HT1Zc",
  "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",
  "hHJhTz84Ojo5NjIsJR0TCf8AHwAABw8WHS4/UGBwf42apa60usDI1d3e3uLm6e3x9Pj8gv8S+fX08/Dq5NjJzt3n6/Dq49vUz4TN",
  "I8rFwb/Hz9fe3+Dg4eLj5OTl5ubn5+jo6erq6+vl2t7p7vP4/pz/FPjn1cOyoI99a1pINyUcHBsYFRAJAv8AgwAeARIiMUFQXmt3",
  "gouSmJ6msrvAwMHFyMzP09fa3ujz/YX/Bfnq2+Dv/YD/A/738OyE6yjn49/b19PPyMDBwsPExcbJ1t7d08nKysvLzM3NyMLGzNHW",
  "2+Hm6/D1+pb/Dv7x3868q5mHdmRTQS8eDP8AiwAqAxIhLzxJVF9ob3V7g4+YnqKio6errrK1ub3F0Nrf4+bq7fH09/v+/Orn+Y7/",
  "Mfz49PDr3s69q6WmtcfY6Pj159nTzcjCvbeyrKeqr7S5vsTJztPY3eLl6Ovt8PP2+Pv+iP8R/vry6dzPwrKikYBvXUs6KBcF/wCN",
  "ACkNGiYxPEVMU1lha3V8gYSEhomNkZSYm6Ktt77CxcnMz9PW2t3h49zg8f2Q/0r47+DPvqyapbbI2uv6//v18Orl39rUzsnDvrm4",
  "sainrLG2u8DEx8rN0NLV2Nvd4OPm6evu8e/s6ebj4N3Xz8a6raCThHRkVEMyIQ//AI8ARwMOGCEpMDY+SFFZX2NmZmhsb3N3en+K",
  "lJyhpKirrrK1uby/w8XCz9rm6eLj4+Tl5ubn6Onp6uvs7O3t5d3UzMCyopiqvM7g8oT/N/z28evm4NvY1Mu9rp6UmZ6jp6msr7K0",
  "t7q9wMLFyMvN0NPRzsvIxcK/u7Sso5iLfnFkVUY2JhYF/wCSAEYGDRQbJS42PUJGR0dLTlJVWV1ncXl/g4aKjZGUmJueoqWnrLfC",
  "ysvHxMXGx8fIycrKy8zNzc7Pz8rCurGpnpGTpLXF09/r94f/Mf339uzbybimmqCmrLCxraacl5mcn6Kkp6qtsLK1s7CtqqekoZ6Y",
  "kYmAdWlcT0I0JhcI/wCWAEsCCxMaICUoKSktMTQ4O0RNVl1iZWlscHN2en2BhIeJlZ+nrK2qpqeoqKmqq6usra6ur7Cxsa6nn5aO",
  "hXuHlqSwvMjU3OPr8fX4+vz9gP8v/vjt3Mq4q7W9w8nOz8m+sqaYioGEh4mMj5KVlpaTj4yJhoOAfHVuZl1TRzotIBMF/wCbAHgD",
  "BwoLDA8TFxohKjM6QERIS09SVVlcYGNnaXJ8hIuOj42IiYqKi4yNjY6PkJCRkpOTkYyEfHNrZ3WCjpqlsbnAyM/T2Nrc3d/h4uTh",
  "3NbMvrjFz9jf5evs4NXHuKiXhXRpbG5xdHd4eHVyb2xpZmNfWVJLQzowJBgL/wCmABcHEBceIycqLTE0ODs/QkVJT1lhaG1wcW+A",
  "azBsbW5ub3BxcXJzdHR1c29pYVlQU19rd4ONlp2lrLK2ury+v8HDxMbEv7mztcbX5/L7gP8f9uTSwK6cinhlU1BTVllaWVdUUU5L",
  "SEVCPTcvKCAXDQL/AKoAaAEFCQwQExcaHSEkKCw2PkZLUFJSUU5MTU5PT1BRUlJTVFVVVlZVUk1GPjU8SFRganN6gomQlJmcnqCh",
  "o6SmqKeinaa4ytzu/v/48Oni2Mq6qZiGdWNRPzU4Ozw7OTYzMC0qJyQgGxQMBf8AtgBbAwcKEhsjKS4yNDQzMC4vMDAxMjMzNDU2",
  "Njc4ODc0MCojGyYyPUdQV19mbXN3fH6AgoOFhoiJiYWQobHB0Nvg4tzVzca/tambjHxsW0o5JxodHh0bGBUSDwwJBgP/AL8ASgcM",
  "ERQWFhUTEBESEhMUFRUWFxgYGRoaGRcTDgcDDxokLTU8Q0tRVVpeYGJjZWdoamtrdIOToa64v8LEwLmyq6Ockod6bF1OPi4dDf8A",
  "6QArAQoSGSAoLjQ4PUBCREVHSUpMTVVkcn+LlZyhpKajnZaPiIB5b2RYSz0vIBD/AO4AJgUMEhYbHyIkJicpKiwuNUNQXWhyeoCD",
  "hoeGgXtzbGVdVkxCNikcDv8A9AAgAgQGCAkLDA4UIS46RU5XXWJmaGloZF9YUElCOjIpHxMH/wD+ABULFyIrNDtBRUhKS0pHQjw1",
  "LSYfGA8G/wD/AIAAEAgRGB4jJyosLSwpJSAZEgsD/wD/AIYAAwIGCQyADgILCAP/AP8A/wD/AP8A/wD/AP8A/wCRAA==",
].join("");

let coverageGrid: Uint8Array | null = null;

function coverageGridBytes(): Uint8Array {
  if (!coverageGrid) {
    const binary = atob(NL_COVERAGE_RLE_B64);
    const bytes = new Uint8Array(NL_COVERAGE_WIDTH * NL_COVERAGE_HEIGHT);
    let srcIndex = 0;
    let dstIndex = 0;
    while (srcIndex < binary.length && dstIndex < bytes.length) {
      const header = binary.charCodeAt(srcIndex++);
      if (header >= 128) {
        const count = header - 128 + 3;
        const value = binary.charCodeAt(srcIndex++);
        bytes.fill(value, dstIndex, dstIndex + count);
        dstIndex += count;
      } else {
        const count = header + 1;
        for (let k = 0; k < count; k += 1) {
          bytes[dstIndex++] = binary.charCodeAt(srcIndex++);
        }
      }
    }
    coverageGrid = bytes;
  }
  return coverageGrid;
}

/** 0 outside the fade, 1 inside the Netherlands, smooth in between. */
export function nlHillshadeCoverage(lon: number, lat: number): number {
  const grid = coverageGridBytes();
  const gx = (lon - NL_COVERAGE_LON0) / NL_COVERAGE_STEP - 0.5;
  const gy = (lat - NL_COVERAGE_LAT0) / NL_COVERAGE_STEP - 0.5;
  if (gx < 0 || gy < 0 || gx > NL_COVERAGE_WIDTH - 1 || gy > NL_COVERAGE_HEIGHT - 1) {
    return 0;
  }
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(x0 + 1, NL_COVERAGE_WIDTH - 1);
  const y1 = Math.min(y0 + 1, NL_COVERAGE_HEIGHT - 1);
  const tx = gx - x0;
  const ty = gy - y0;
  const i00 = grid[y0 * NL_COVERAGE_WIDTH + x0] ?? 0;
  const i10 = grid[y0 * NL_COVERAGE_WIDTH + x1] ?? 0;
  const i01 = grid[y1 * NL_COVERAGE_WIDTH + x0] ?? 0;
  const i11 = grid[y1 * NL_COVERAGE_WIDTH + x1] ?? 0;
  const value = (i00 * (1 - tx) + i10 * tx) * (1 - ty) + (i01 * (1 - tx) + i11 * tx) * ty;
  return value / 255;
}
