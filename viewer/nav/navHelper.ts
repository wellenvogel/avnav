/**
 * # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
 #
 #  Permission is hereby granted, free of charge, to any person obtaining a
 #  copy of this software and associated documentation files (the "Software"),
 #  to deal in the Software without restriction, including without limitation
 #  the rights to use, copy, modify, merge, publish, distribute, sublicense,
 #  and/or sell copies of the Software, and to permit persons to whom the
 #  Software is furnished to do so, subject to the following conditions:
 #
 #  The above copyright notice and this permission notice shall be included
 #  in all copies or substantial portions of the Software.
 #
 #  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
 #  OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 #  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHERtime
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 */


export const to360=(a:number)=>{
    while (a < 0) { a += 360; }
    return a % 360;
};

export const to180=(a:number)=>{
    return to360(a+180)-180;
};

export const radians=(a: number)=>{
    return a * Math.PI / 180;
};

export const degrees=(a: number)=>{
    return a * 180 / Math.PI;
};

export type HPoint=[number,number];

export const toCart=(p:HPoint):HPoint=>{
    return [p[1] * Math.sin(radians(p[0])),
        p[1] * Math.cos(radians(p[0]))];
}

export const toPol=(c:HPoint)=>{
    return [to360(90 - degrees(Math.atan2(c[1], c[0]))),
        Math.sqrt(c[0] * c[0] + c[1] * c[1])];
}

export const addPolar=(a:HPoint ,b:HPoint)=>{
    a=toCart(a);
    b=toCart(b);
    return toPol([a[0]+b[0],a[1]+b[1]]);
}
export const NM = 1852;

export const unitToFactor=(unit:string)=>{
    if (unit == 'ft') return 1/3.280839895; // feet
    if (unit == 'yd') return 3/3.280839895; // yards
    if (unit == 'km') return 1000.0;
    if (unit == 'nm') return NM;
    return 1.0;
}
export const DEPTH_UNITS=['nm','m','km','ft','yd'];
