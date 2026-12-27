import{r as e}from"./rolldown-runtime-XKyaHtl9.js";import{n as t,t as n}from"./jsx-runtime-C3cWAN_r.js";import{$ as r,E as i,G as a,H as o,I as s,L as c,N as l,O as u,P as d,Q as f,S as p,U as m,V as h,W as g,_,a as v,at as y,b,c as x,ct as S,d as C,et as w,f as T,i as E,it as D,k as O,lt as k,m as A,o as j,ot as M,p as N,r as P,rt as ee,s as F,st as te,t as ne,tt as re,u as I,ut as ie,x as L,z as R}from"./LiveView-DOXLmoHA.js";import{a as ae,i as oe,n as se,o as ce,r as le,t as ue}from"./sim-CILVUIrh.js";var z=e(t(),1),B=new p,de=new S,V=class extends s{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new l([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new l([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new c(t,6,1);return this.setAttribute(`instanceStart`,new R(n,3,0)),this.setAttribute(`instanceEnd`,new R(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new c(t,6,1);return this.setAttribute(`instanceColorStart`,new R(n,3,0)),this.setAttribute(`instanceColorEnd`,new R(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new ie(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new p);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),B.setFromBufferAttribute(t),this.boundingBox.union(B))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new ee),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)de.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(de)),de.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(de));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}};L.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new te},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},b.line={uniforms:M.merge([L.common,L.fog,L.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = perspective ? normalize( mix( start.xyz, end.xyz, 0.5 ) ) : vec3( 0.0, 0.0, - 1.0 );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;

				// only shift the depth of vertices in front of the camera (#35137)
				if ( clip.w > 0.0 ) clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				float len;

				if ( isOrthographic ) {

					// View rays are parallel to the z axis so the distance reduces to camera-space XY
					vec2 lineDir = worldEnd.xy - worldStart.xy;
					float t = clamp( dot( worldPos.xy - worldStart.xy, lineDir ) / dot( lineDir, lineDir ), 0.0, 1.0 );
					len = length( worldStart.xy + lineDir * t - worldPos.xy );

				} else {

					// Find the closest points on the view ray and the line segment
					vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
					vec3 lineDir = worldEnd - worldStart;
					vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

					vec3 p1 = worldStart + lineDir * params.x;
					vec3 p2 = rayEnd * params.y;
					vec3 delta = p1 - p2;
					len = length( delta );

				}

				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};var fe=class extends w{constructor(e){super({type:`LineMaterial`,uniforms:M.clone(b.line.uniforms),vertexShader:b.line.vertexShader,fragmentShader:b.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},H=new k,pe=new S,U=new S,W=new k,G=new k,K=new k,me=new S,he=new m,q=new h,ge=new S,_e=new p,ve=new ee,J=new k,Y,ye;function be(e,t,n){return J.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),J.multiplyScalar(1/J.w),J.x=ye/n.width,J.y=ye/n.height,J.applyMatrix4(e.projectionMatrixInverse),J.multiplyScalar(1/J.w),Math.abs(Math.max(J.x,J.y))}function xe(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){q.start.fromBufferAttribute(i,r),q.end.fromBufferAttribute(a,r),q.applyMatrix4(n);let o=new S,s=new S;Y.distanceSqToSegment(q.start,q.end,s,o),s.distanceTo(o)<ye*.5&&t.push({point:s,pointOnLine:o,distance:Y.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function Se(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,s=e.geometry,c=s.attributes.instanceStart,l=s.attributes.instanceEnd,u=Math.min(s.instanceCount,c.count),d=-t.near;Y.at(1,K),K.w=1,K.applyMatrix4(t.matrixWorldInverse),K.applyMatrix4(r),K.multiplyScalar(1/K.w),K.x*=i.x/2,K.y*=i.y/2,K.z=0,me.copy(K),he.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,s=u;t<s;t++){if(W.fromBufferAttribute(c,t),G.fromBufferAttribute(l,t),W.w=1,G.w=1,W.applyMatrix4(he),G.applyMatrix4(he),W.z>d&&G.z>d)continue;if(W.z>d){let e=W.z-G.z,t=(W.z-d)/e;W.lerp(G,t)}else if(G.z>d){let e=G.z-W.z,t=(G.z-d)/e;G.lerp(W,t)}W.applyMatrix4(r),G.applyMatrix4(r),W.multiplyScalar(1/W.w),G.multiplyScalar(1/G.w),W.x*=i.x/2,W.y*=i.y/2,G.x*=i.x/2,G.y*=i.y/2,q.start.copy(W),q.start.z=0,q.end.copy(G),q.end.z=0;let s=q.closestPointToPointParameter(me,!0);q.at(s,ge);let u=o.lerp(W.z,G.z,s),f=u>=-1&&u<=1,p=me.distanceTo(ge)<ye*.5;if(f&&p){q.start.fromBufferAttribute(c,t),q.end.fromBufferAttribute(l,t),q.start.applyMatrix4(a),q.end.applyMatrix4(a);let r=new S,i=new S;Y.distanceSqToSegment(q.start,q.end,i,r),n.push({point:i,pointOnLine:r,distance:Y.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var Ce=class extends g{constructor(e=new V,t=new fe({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)pe.fromBufferAttribute(t,e),U.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+pe.distanceTo(U);let i=new c(r,2,1);return e.setAttribute(`instanceDistanceStart`,new R(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new R(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;Y=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;ye=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),ve.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?ye*.5:be(r,Math.max(r.near,ve.distanceToPoint(Y.origin)),s.resolution),ve.radius+=c,Y.intersectsSphere(ve)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),_e.copy(o.boundingBox).applyMatrix4(a);let l;l=n?ye*.5:be(r,Math.max(r.near,_e.distanceToPoint(Y.origin)),s.resolution),_e.expandByScalar(l),Y.intersectsBox(_e)!==!1&&(n?xe(this,t):Se(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(H),this.material.uniforms.resolution.value.set(H.z,H.w))}},we=class extends V{constructor(){super(),this.isLineGeometry=!0,this.type=`LineGeometry`}setPositions(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setPositions(n),this}setColors(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setColors(n),this}setFromPoints(e){let t=e.length-1,n=new Float32Array(6*t);for(let r=0;r<t;r++)n[6*r]=e[r].x,n[6*r+1]=e[r].y,n[6*r+2]=e[r].z||0,n[6*r+3]=e[r+1].x,n[6*r+4]=e[r+1].y,n[6*r+5]=e[r+1].z||0;return super.setPositions(n),this}fromLine(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}},Te=class extends Ce{constructor(e=new we,t=new fe({color:Math.random()*16777215})){super(e,t),this.isLine2=!0,this.type=`Line2`}},Ee=.56,X=[.63,1.14],De=[2.43,.07],Oe=.9,ke=11.18,Ae=Math.PI*2,je=-Math.atan2(X[1]-De[1],De[0]-X[0]),Me=Math.PI/2-.012,Z=Math.hypot(X[1]-De[1],De[0]-X[0]);function Ne(e,t,n){let a=2048,o=2048,s=document.createElement(`canvas`),c=s.getContext(`2d`),l=e=>`#`+new u(e).getHexString();s.width=a,s.height=o,c.fillStyle=l(e),c.fillRect(0,0,a,o);let d=5,p=()=>(d=d*48271%2147483647)/2147483647,m=e=>(1-e)*o;for(let e=0;e<16;e++)c.fillStyle=`rgba(30,38,44,${.012+p()*.02})`,c.fillRect(p()*a,0,30+p()*150,o);let h=c.createLinearGradient(0,o,0,o*.42);h.addColorStop(0,`rgba(46,42,38,.62)`),h.addColorStop(.25,`rgba(58,53,48,.3)`),h.addColorStop(1,`rgba(70,64,58,0)`),c.fillStyle=h,c.fillRect(0,o*.42,a,o);for(let e=0;e<260;e++){let e=p()*a,t=(.12+p()**2*.5)*o,n=c.createLinearGradient(0,o,0,o-t);n.addColorStop(0,`rgba(38,34,31,${.05+p()*.12})`),n.addColorStop(1,`rgba(38,34,31,0)`),c.fillStyle=n,c.fillRect(e,o-t,3+p()*26,t)}c.strokeStyle=`rgba(40,48,54,.34)`;for(let e=1;e<12;e++)c.lineWidth=e%4?1.6:4,c.beginPath(),c.moveTo(0,m(e/12)),c.lineTo(a,m(e/12)),c.stroke();c.fillStyle=`rgba(40,48,54,.26)`;for(let e=4;e<12;e+=4)for(let t=0;t<a;t+=16)c.fillRect(t,m(e/12)-9,3,3),c.fillRect(t,m(e/12)+7,3,3);c.strokeStyle=`rgba(40,48,54,.16)`,c.lineWidth=1.5;for(let e=0;e<12;e++)for(let t=0;t<4;t++){let n=(t+e%2*.5)/4*a;c.beginPath(),c.moveTo(n,m(e/12)),c.lineTo(n,m((e+1)/12)),c.stroke()}c.fillStyle=l(t),c.fillRect(0,m(.865),a,o*.036),c.fillStyle=l(n);for(let e of[0,2])c.fillRect(e/4*a,m(.822),a/4,o*.012);let g=new i(s);return g.colorSpace=r,g.anisotropy=8,g.wrapS=f,g}function Pe(e,t,n){let r=[[.075,.62],[.085,.5],[.072,.42],[.1,.33],[.155,.2],[.2,.06],[.228,-.1]],i=t=>[t[0]*e,t[1]*e];return P(E(_(r.map(i),56),t),E(_([...r].reverse().map(([e,t])=>i([e-.014,t])),56),n),E(new y(.221*e,.012*e,10,64),t,[0,-.1*e,0],[Math.PI/2,0,0]),E(new y(.168*e,.009*e,8,56),t,[0,.17*e,0],[Math.PI/2,0,0]))}function Fe(e,t,n){let r=.7,i=.86,a=.13,o=new d,s=(t,n,r)=>o.add(E(N(t,a*.86,.016,.004,1),e,n,r));for(let t of[-.7/2,r/2])o.add(E(N(i,a,.034,.01,2),e,[.79,0,t]));for(let t of[.36,1.22])o.add(E(N(.034,a,.734,.01,2),e,[t,0,0]));for(let e of[1,-1])for(let t=-.7;t<1.56;t+=.172){let n=[],a=(e,t)=>{e>-1e-6&&e<.860001&&t>-.7/2-1e-6&&t<.35000099999999995&&n.push([e,t])};if(a(0,e*(0-t)+0),a(i,e*(i-t)),a(t+-.7/2*e,-.7/2),a(t+r/2*e,r/2),n.length<2)continue;n.sort((e,t)=>e[0]-t[0]);let[o,c]=[n[0],n.at(-1)],l=Math.hypot(c[0]-o[0],c[1]-o[1]);l>.08&&s(l,[.36+(o[0]+c[0])/2,0,(o[1]+c[1])/2],[0,-Math.atan2(c[1]-o[1],c[0]-o[0]),0])}return o.add(E(F(.062,.4,.012,32),t,[.18,0,0],[0,0,Math.PI/2]),E(N(.13,.17,.3,.03),n,[.3,0,0])),j(o)}function Ie(e,t,n,r,i){let a=Array.from({length:e},(e,a)=>E(F(n*(1-a*.17),t,.008,28),a?r:i)),o=P(a),s=new S,c=new S,l=new S(0,1,0);return o.userData.span=(n,r)=>{s.set(...n),c.set(...r);let i=s.distanceTo(c),u=Math.min(t,i);o.position.copy(s),o.quaternion.setFromUnitVectors(l,c.sub(s).normalize()),a.forEach((n,r)=>{n.scale.y=u/t,n.position.y=u/2+(i-u)*(e>1?r/(e-1):0)})},o}function Le(e,t,n,r){let i=.27,a=.1,o=new re,s=new re;o.moveTo(0,-.27),o.lineTo(Z*.34,-.2592),o.quadraticCurveTo(Z*.72,-.1*1.5,Z-.02,-.1),o.lineTo(Z-.02,a),o.quadraticCurveTo(Z*.72,a*1.5,Z*.34,i*.96),o.lineTo(0,i),o.closePath(),s.moveTo(.06,-.06),s.lineTo(Z*.5,-.115),s.lineTo(Z-.1,-.03),s.lineTo(Z-.1,.02),s.lineTo(.06,.02),s.closePath();let c=[Math.PI/2,0,0],l=P(E(x(o,.035,.012),e,[0,.052,0],c),E(x(s,.02,.006),t,[0,0,.13]),E(x(s,.02,.006),t,[0,0,-.13]),E(F(.06,.5,.012,32),n,[0,0,0],c),E(F(.05,.34,.01,28),n,[1.3,-.05,0],c),E(N(.3,.012,.09,.004),r,[Z*.63,.084,0]));j(l);let u=j(P(E(_([[0,-.07],[.25,-.07,.02],[.27,-.03,.02],[.12,.03,.02],[0,.04]],48),t),E(new D(.075,24,16),n,[0,.03,0])));u.position.set(Z,0,0);let d=P(l,u),f=Ie(4,.9,.062,n,t),p=Ie(4,.9,.062,n,t),m=P(v(d,[X[0],X[1],0]),f,p);return m.userData.set=e=>{let t=Me+(je-Me)*e,n=Math.cos(t),r=Math.sin(t),i=X[0]+1.3*n+.05*r,a=X[1]+1.3*r-.05*n;d.rotation.z=t,u.rotation.z=-je*e,f.userData.span([.54,3.36,.24],[i,a,.11]),p.userData.span([.54,3.36,-.24],[i,a,-.11])},m}function Re({shell:e=15330284,cap:t=15750699,dark:n=2238252,legs:r=1,tilt:i=0,light:o=5226928}={}){let s=I(e,{roughness:.45}),c=I(t,{roughness:.5}),l=I(n,{roughness:.58}),u=I(1382685,{roughness:.85,clearcoat:0,side:2}),f=C(11844031,.34),p=C(8221023,.46),m=C(9407110,.4),h=I(16777215,{roughness:.46,map:Ne(e,t,n)}),g=new a({color:o}),y=new d,b=(...e)=>y.add(...e);b(E(new O(Ee,Ee,9.2,128,1,!0),h,[0,6.1,0])),b(E(_([[Ee,10.7],[.5720000000000001,10.72],[.5720000000000001,11.93,.015],[.556,11.95],[.515,11.95,.01],[.515,10.76],[0,10.76]],128),l),E(_([[0,11.32],[.2,11.29],[.36,11.18],[.47,11],[.515,10.78]],96),s),E(F(.045,.7,.01,28),f,[0,11.5,0]),E(_([[0,11.98],[.13,11.95],[.13,11.9,.01],[0,11.86]],40),c));for(let e=0;e<12;e++){let t=e/12*Ae;b(v(P(E(N(.02,1.1,.035,.005,1),u,[.51,11.35,0])),[0,0,0],[0,t,0]))}b(E(_([[.5700000000000001,1.62],[.6150000000000001,1.52,.02],[.6150000000000001,.86,.03],[.5800000000000001,.74,.02],[.3,.74]],128),l),E(T(.6240000000000001,Ee,.035,.006,128),c,[0,1.5,0]));for(let e=0;e<6;e++){let t=e/6*Ae+.26,n=Pe(.62,m,u);n.position.set(.385*Math.cos(t),.62,.385*Math.sin(t)),b(n)}b(E(N(.05,8.9,.15,.018),s,[0,6.15,.5720000000000001],[0,Math.PI/2,0]),E(N(.035,6.2,.07,.012),l,[Ee*Math.cos(2.5),5.2,Ee*Math.sin(2.5)],[0,-2.5,0]));for(let e=0;e<4;e++){let t=e*Math.PI/2+Math.PI/4,n=v(P(),[0,0,0],[0,-t,0]);n.add(E(N(.09,.2,.26,.025),l,[.5900000000000001,10.98,0]),E(N(.02,.3,.05,.008),g,[.5720000000000001,10.45,0]));for(let e of[-.07,.07])n.add(E(_([[.012,.03],[.03,-.02],[.024,-.02],[.008,.02]],20),f,[.64,10.98,e],[0,0,Math.PI/2]));e%2&&n.add(E(N(.012,.34,.22,.01),l,[.5630000000000001,3.95,.24])),y.add(n)}for(let e=0;e<4;e++){let t=v(P(E(N(.12,.2,.64,.025),l,[.6100000000000001,X[1],0]),E(N(.07,.16,.62,.025),l,[.5700000000000001,3.4,0])),[0,0,0],[0,-(e*Math.PI/2+Math.PI/4),0]);y.add(t)}j(y);let x=v(P(v(Pe(1.06,m,u),[0,-.36,0])),[0,Oe,0]);j(x);let S=[0,Math.PI,-Math.PI/2,Math.PI/2].map(e=>{let t=Fe(p,f,l),n=v(P(v(t,[.38000000000000006,0,0])),[0,ke,0],[0,e,0]);return n.userData.turn=t,n}),w=[0,1,2,3].map(e=>v(P(Le(s,l,f,c)),[0,0,0],[0,-(e*Math.PI/2+Math.PI/4),0])),D=P(y,x,S,w),k=P(D);return k.rotation.z=i,k.userData={swivel:x,body:D,exit:-.36-.106,setLegs(e){let t=e*e*(3-2*e);w.forEach(e=>e.children[0].userData.set(t))},setFins(e){S[0].userData.turn.rotation.x=e[0],S[1].userData.turn.rotation.x=-e[1],S[2].userData.turn.rotation.x=-e[2],S[3].userData.turn.rotation.x=e[3]},setSwivel(e,t){x.rotation.set(t,0,-e)}},k.userData.setLegs(r),k}var ze=`
float h3(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return .55*n3(p)+.3*n3(p*2.1+3.)+.15*n3(p*4.3+7.);}
vec3 fire(float t){return mix(mix(vec3(.62,.13,.03),vec3(1.,.47,.12),smoothstep(0.,.42,t)),mix(vec3(1.,.78,.42),vec3(1.,.97,.9),smoothstep(.72,1.05,t)),smoothstep(.38,.8,t));}`,Be=`varying vec3 vP;varying vec3 vE;void main(){vP=position;vE=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;function Ve(){let e=1.6,t=9.5,n={transparent:!0,depthWrite:!1,side:1,blending:5,blendSrc:201,blendDst:205},r={power:{value:0},time:{value:0},ground:{value:99},day:{value:0}},i=new g(new O(e,e,t,24).translate(0,-9.5/2,0),new w({...n,uniforms:r,depthTest:!0,vertexShader:Be,fragmentShader:`
varying vec3 vP;varying vec3 vE;uniform float power,time,ground,day;${ze}
void main(){
 vec3 d=normalize(vP-vE);float a=dot(d.xz,d.xz),b=dot(vE.xz,d.xz),c=dot(vE.xz,vE.xz)-${(e*e).toFixed(2)},q=b*b-a*c;
 if(q<=0.)discard;q=sqrt(q);float t0=max(0.,(-b-q)/max(a,1e-5)),t1=(-b+q)/max(a,1e-5);
 float ya=(0.-vE.y)/d.y,yb=(-${t.toFixed(1)}-vE.y)/d.y;t0=max(t0,min(ya,yb));t1=min(t1,max(ya,yb));
 if(t1<=t0)discard;
 float len=2.8+5.6*power,st=(t1-t0)/34.,jit=h3(vec3(gl_FragCoord.xy,time*60.));vec3 col=vec3(0.);float al=0.;
 for(int i=0;i<34;i++){
  vec3 p=vE+d*(t0+st*(float(i)+jit));float s=-p.y,r=length(p.xz),end=min(len,ground);
  if(s<0.||s>ground)continue;
  float k=s/len,w=.22+.2*smoothstep(0.,.5,s)+.3*k,spread=ground<len?1.1*exp(-(ground-s)*2.4)*(1.-ground/len):0.;w+=spread;
  float n=fb(vec3(p.x*3.4,p.y*1.5+time*17.,p.z*3.4)),n2=n3(vec3(p.x*7.,p.y*3.+time*31.,p.z*7.));
  float edge=r/(w*(.72+.62*n)),body=(1.-smoothstep(.25,1.05,edge))*(1.-smoothstep(.45,1.,k+.32*(n-.5)));
  float diamond=.5+.5*cos(s*9.2/(.75+.5*power)),core=(1.-smoothstep(0.,.62,r/(.15+.05*k)))*exp(-s*.55)*(.55+.75*pow(diamond,3.));
  float heat=clamp(body*(1.22-.74*k)+core*.8-.2*(n2-.4)*k,0.,1.3),den=(body*(1.25-.6*k)+core*2.4)*st*3.;
  float o=1.-exp(-den);col+=(1.-al)*o*fire(heat)*(1.2+.6*core);al+=(1.-al)*o;if(al>.985)break;
 }
 float on=smoothstep(.02,.3,power);gl_FragColor=vec4(col*on,al*on*mix(.42,.96,day));
}`})),a=5.2,o=1.5,s={power:{value:0},time:r.time,near:{value:0},day:r.day},c=new g(new O(a,a,o,40).translate(0,o/2,0),new w({...n,uniforms:s,depthTest:!0,vertexShader:Be,fragmentShader:`
varying vec3 vP;varying vec3 vE;uniform float power,time,near,day;${ze}
void main(){
 vec3 d=normalize(vP-vE);float a=dot(d.xz,d.xz),b=dot(vE.xz,d.xz),c=dot(vE.xz,vE.xz)-${(a*a).toFixed(2)},q=b*b-a*c;
 if(q<=0.)discard;q=sqrt(q);float t0=max(0.,(-b-q)/max(a,1e-5)),t1=(-b+q)/max(a,1e-5),ya=(${o.toFixed(1)}-vE.y)/d.y,yb=(0.-vE.y)/d.y;t0=max(t0,min(ya,yb));t1=min(t1,max(ya,yb));
 if(t1<=t0)discard;
 float st=(t1-t0)/22.,jit=h3(vec3(gl_FragCoord.xy,time*60.));vec3 col=vec3(0.);float al=0.,reach=1.1+2.9*near*power;
 for(int i=0;i<22;i++){
  vec3 p=vE+d*(t0+st*(float(i)+jit));float r=length(p.xz),an=atan(p.z,p.x),n=fb(vec3(cos(an)*3.+p.x*.5,r*1.7-time*9.,sin(an)*3.+p.z*.5)),k=r/reach;
  float tall=.1+.16*k+.25*n*k,body=(1.-smoothstep(.2,1.,p.y/tall))*(1.-smoothstep(.35,1.,k+.5*(n-.5)));
  float o=1.-exp(-body*st*2.6);col+=(1.-al)*o*fire(clamp(1.1-.75*k-.2*n,0.,1.1))*1.15;al+=(1.-al)*o;
 }
 float on=near*smoothstep(.05,.35,power);gl_FragColor=vec4(col*on,al*on*mix(.4,.9,day));
}`}));return i.frustumCulled=c.frustumCulled=!1,i.renderOrder=9,c.renderOrder=8,{flame:i,splash:c,set(e,t,n,a){r.power.value=e,r.time.value=t%600,r.ground.value=n,r.day.value=+!!a,s.power.value=e,s.near.value=Math.max(0,Math.min(1,1-(n-.4)/6)),i.visible=e>.02,c.visible=i.visible&&s.near.value>0}}}var Q=12/47,He=62,Ue=900,We=(e,t,n)=>{let r=document.createElement(`canvas`);r.width=r.height=e;let i=r.getContext(`2d`);return i.translate(e/2,e/2),n(i,n=>n*Q/t*e/2),r},Ge=e=>()=>(e=e*48271%2147483647)/2147483647,Ke=e=>(t,n)=>{let r=Ge(9),i=n(Ue/Q),a=e?`255,255,255`:`30,44,52`,o=e=>n(820)+n(95)*Math.sin(e/n(430)+.8)+n(40)*Math.sin(e/n(150))+n(12)*Math.sin(e/n(47));t.fillStyle=e?`#232c30`:`#929b98`,t.fillRect(-i,-i,2*i,2*i);for(let o=0;o<420;o++){let o=r()*6.28,s=Math.sqrt(r())*i,c=n(90+r()*260);t.save(),t.translate(s*Math.cos(o),s*Math.sin(o)),t.rotate(.32+(r()<.5?0:1.57)),t.fillStyle=r()<.5?`rgba(${a},${(.008+r()*.02).toFixed(3)})`:`rgba(${e?`10,16,18`:`74,92,78`},${((.05+r()*.14)*(e?1:.55)).toFixed(3)})`,t.fillRect(-c/2,-c/3,c,c*.66),t.restore()}t.beginPath(),t.moveTo(i,-i);for(let e=-i;e<=i;e+=6)t.lineTo(o(e),e);t.lineTo(i,i),t.closePath(),t.fillStyle=e?`#101a20`:`#6f8f9c`,t.fill();for(let[r,a]of[[n(34),.05],[n(16),.08],[n(5),.3]]){t.beginPath();for(let e=-i;e<=i;e+=6)t.lineTo(o(e),e);t.lineWidth=Math.max(1.2,r),t.strokeStyle=`rgba(${e?`190,214,220`:`255,255,255`},${e?a:a*2})`,t.stroke()}t.strokeStyle=`rgba(${e?`176,188,194`:`232,236,236`},${e?.3:.75})`,t.lineWidth=Math.max(1.4,n(9)),t.lineCap=`round`;for(let e of[[[-40,30],[-210,120],[-640,150],[-1500,640],[-3400,900]],[[-640,150],[-560,-480],[-820,-1500],[-600,-3400]],[[-560,-480],[240,-900],[520,-1700]]])t.beginPath(),e.forEach(([e,r],i)=>i?t.lineTo(n(e),n(r)):t.moveTo(n(e),n(r))),t.lineJoin=`round`,t.stroke();t.strokeStyle=`rgba(${a},${e?.16:.3})`,t.lineWidth=1.5;for(let e of[250,500,1e3])t.beginPath(),t.arc(0,0,n(e),0,7),t.stroke()},qe=e=>(t,n)=>{let r=Ge(21),i=n(He/Q);t.fillStyle=e?`#2a3337`:`#8f9896`,t.fillRect(-i,-i,2*i,2*i);for(let a=0;a<700;a++){let a=r()*6.28,o=Math.sqrt(r())*i,s=n(6+r()*34),c=o*Math.cos(a),l=o*Math.sin(a),u=t.createRadialGradient(c,l,0,c,l,s),d=r()<.55?`8,14,16`:`255,255,255`,f=d===`8,14,16`?r()*(e?.2:.055):r()*(e?.035:.06);u.addColorStop(0,`rgba(${d},${f.toFixed(3)})`),u.addColorStop(1,`rgba(${d},0)`),t.fillStyle=u,t.fillRect(c-s,l-s,2*s,2*s)}for(let a=0;a<9e3;a++){t.fillStyle=r()<.5?`rgba(6,12,14,${(r()*(e?.22:.1)).toFixed(3)})`:`rgba(255,255,255,${(r()*(e?.06:.1)).toFixed(3)})`;let a=n(.2+r()*.6);t.fillRect((r()*2-1)*i,(r()*2-1)*i,a,a)}t.strokeStyle=e?`#3c474d`:`#b2b9b9`,t.lineCap=`round`,t.lineWidth=n(9),t.beginPath(),t.moveTo(n(-20),n(16)),t.quadraticCurveTo(n(-90),n(70),n(-250),n(128)),t.stroke(),t.fillStyle=e?`#39444a`:`#7d8786`,t.beginPath(),t.arc(0,0,n(29),0,7),t.fill(),t.save(),t.beginPath(),t.arc(0,0,n(29),0,7),t.clip(),t.strokeStyle=e?`rgba(10,14,16,.5)`:`rgba(70,80,84,.28)`,t.lineWidth=Math.max(1,n(.16));for(let e=-36;e<=36;e+=6)t.beginPath(),t.moveTo(n(e),-i),t.lineTo(n(e),i),t.moveTo(-i,n(e)),t.lineTo(i,n(e)),t.stroke();t.restore()},Je=e=>(t,n)=>{let r=Ge(33),i=n(20);t.beginPath(),t.arc(0,0,i,0,7),t.clip(),t.fillStyle=e?`#7b868c`:`#b4bbbc`,t.fillRect(-i,-i,2*i,2*i);for(let e=0;e<1400;e++){let e=r()*6.28,a=Math.sqrt(r())*i;t.fillStyle=`rgba(${r()<.5?`20,26,30`:`255,255,255`},${(r()*.07).toFixed(3)})`,t.beginPath(),t.arc(a*Math.cos(e),a*Math.sin(e),n(.1+r()*1.3),0,7),t.fill()}t.strokeStyle=`rgba(30,38,44,.3)`,t.lineWidth=n(.12);for(let e=-20;e<=20;e+=5)t.beginPath(),t.moveTo(n(e),-i),t.lineTo(n(e),i),t.moveTo(-i,n(e)),t.lineTo(i,n(e)),t.stroke();let a=t.createRadialGradient(n(1),n(-.6),0,0,0,n(12));a.addColorStop(0,`rgba(22,22,24,.72)`),a.addColorStop(.35,`rgba(30,30,32,.4)`),a.addColorStop(1,`rgba(30,30,32,0)`),t.fillStyle=a,t.fillRect(-i,-i,2*i,2*i);for(let e=0;e<60;e++){let e=r()*6.28;t.strokeStyle=`rgba(24,24,26,${(.04+r()*.1).toFixed(3)})`,t.lineWidth=n(.2+r()*.9),t.beginPath(),t.moveTo(n(2)*Math.cos(e),n(2)*Math.sin(e)),t.lineTo(n(6+r()*11)*Math.cos(e),n(6+r()*11)*Math.sin(e)),t.stroke()}let o=(e,r,i)=>{t.beginPath(),t.arc(0,0,n(e),0,7),t.lineWidth=n(r),t.strokeStyle=i,t.stroke()};o(19.1,1.5,`#c8a66b`),o(10,.5,e?`#4fc1b0`:`#0b6b63`),o(3,.5,`#f4f6f6`),t.strokeStyle=`#f4f6f6`,t.lineWidth=n(.5),t.beginPath();for(let[e,r]of[[4.2,8.4],[11.6,17]])for(let i of[1,-1])t.moveTo(n(e*i),0),t.lineTo(n(r*i),0),t.moveTo(0,n(e*i)),t.lineTo(0,n(r*i));t.stroke()};function Ye(e){let{THREE:t,scene:n,camera:r}=e,i={far:{value:900},size:{value:new t.Vector2(1,1)}},a=`float vig(){vec2 q=abs(gl_FragCoord.xy/uSize*2.-1.);q*=q*q;return 1.-smoothstep(.34,1.02,q.x+q.y);}`,o=[],s=(e,r,s,c,l,u,d)=>{let f=new t.MeshStandardMaterial({roughness:.92,metalness:0,transparent:!0,depthWrite:!1});f.onBeforeCompile=e=>{e.uniforms.uFar=i.far,e.uniforms.uSize=i.size,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vW;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vW=(modelMatrix*vec4(position,1.)).xyz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vW;uniform float uFar;uniform vec2 uSize;`+a).replace(`#include <opaque_fragment>`,`diffuseColor.a*=vig()*(1.-smoothstep(${(s*d).toFixed(2)},${s.toFixed(2)},length(vW.xz)))*(1.-smoothstep(.45,1.,distance(vW.xz,cameraPosition.xz)/uFar));\n#include <opaque_fragment>`)};let p=new t.Mesh(new t.CircleGeometry(s,96),f);p.rotation.x=-Math.PI/2,p.position.y=c,p.receiveShadow=!0,p.renderOrder=l;let m=p.geometry.attributes.uv,h=p.geometry.attributes.position;for(let e=0;e<m.count;e++)m.setXY(e,.5+h.getX(e)/r/2,.5+h.getY(e)/r/2);return n.add(p),o.push({m:f,size:e,half:r,draw:u}),p},c=e.renderer.capabilities.maxTextureSize>=4096&&window.innerWidth>720?2:1;s(2048,Ue,Ue,-.12,-9,Ke,.62),s(1024*c,He,He,-.06,-8,qe,.55),s(1024*c,20*Q,20*Q,0,-7,Je,.999);let l=I(14672869,{roughness:.6}),u=I(4608347,{roughness:.6}),d=C(10134442,.45),f=I(13149803),p=new t.MeshBasicMaterial({color:16774108}),m=new t.MeshBasicMaterial({color:5226928}),h=new t.Group,g=(e,t,n,r,i=0)=>(e.position.set(t*Q,n*Q,r*Q),e.rotation.y=i,h.add(e),e);for(let e of[2.95,4.15,5.1]){let n=new t.Group,r=24*Q,i=58*Math.cos(e),a=58*Math.sin(e);for(let[e,t]of[[-.14,-.14],[.14,-.14],[0,.16]])n.add(A([e,0,t],[e*.4,r,t*.4],.022,d));for(let e=1;e<9;e++)n.add(E(N(.24-e*.012,.018,.24-e*.012,.004,1),d,[0,r*e/9,0]));n.add(E(N(.12,.34,.7,.03),u,[0,r,0]));for(let e of[-.22,0,.22])for(let t of[-.08,.08])n.add(E(N(.02,.12,.17,.008,1),p,[.068,r+t,e]));g(n,i,0,a,Math.PI-e)}g(E(N(16*Q,4.6*Q,9*Q,.05),l),-92,2.3,-58,.5),g(E(N(16.6*Q,.8*Q,9.6*Q,.04),u),-92,4.9,-58,.5),g(E(N(3*Q,2.6*Q,.3*Q,.02),u),-89.8,1.4,-53.9,.5);for(let e of[0,1,2])g(E(_([[0,0],[2.6*Q,0,.05],[2.6*Q,9*Q,.2],[1.2*Q,10.4*Q,.15],[0,10.6*Q]],48),l),-66-e*8,0,-78+e*3),g(E(F(2.66*Q,.5*Q,.01,48),f),-66-e*8,7.4,-78+e*3);for(let[e,t,n]of[[-86,57,.62],[-94,63,.62]])g(E(N(5.2*Q,1*Q,2*Q,.06),l),e,1.1,t,-n),g(E(N(2*Q,.9*Q,1.8*Q,.08),u),e-.2,1.9,t,-n);for(let e=0;e<24;e++){let t=e/24*2*Math.PI;g(E(F(.34*Q,.28*Q,.02,16),m),20.9*Math.cos(t),.12,20.9*Math.sin(t))}j(h),n.add(h);let v=document.createElement(`canvas`);v.width=v.height=256;let y=v.getContext(`2d`),b=Ge(77);for(let e=0;e<46;e++){let e=b()*6.28,t=b()**.7*74,n=128+t*Math.cos(e)*1.25,r=134+t*Math.sin(e)*.62,i=16+b()*36,a=y.createRadialGradient(n,r,0,n,r,i);a.addColorStop(0,`rgba(255,255,255,.17)`),a.addColorStop(1,`rgba(255,255,255,0)`),y.fillStyle=a,y.fillRect(0,0,256,256)}let x=e=>(e.onBeforeCompile=e=>{e.uniforms.uSize=i.size,e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform vec2 uSize;`+a).replace(`#include <opaque_fragment>`,`diffuseColor.a*=vig();
#include <opaque_fragment>`)},e),S=new t.CanvasTexture(v),w=Array.from({length:22},(e,r)=>{let i=new t.Sprite(x(new t.SpriteMaterial({map:S,transparent:!0,depthWrite:!1,opacity:0}))),a=[2560,2050,1500,960][r%4],o=b()*6.28,s=(30+b()*420)*Q*1.6;return i.position.set(s*Math.cos(o)+20,(a+(b()-.5)*180)*Q,s*Math.sin(o)),i.scale.set(70+b()*90,34+b()*40,1),i.renderOrder=2,n.add(i),i}),T=Array.from({length:90},()=>[b()*44-22,b()*60,b()*44-22,.5+b()]),D=new t.BufferGeometry,O=new Float32Array(540),k=new t.LineSegments(D,new t.LineBasicMaterial({transparent:!0,depthWrite:!1}));D.setAttribute(`position`,new t.BufferAttribute(O,3)),k.frustumCulled=!1,k.renderOrder=3,n.add(k);let M=()=>{for(let n of o){n.m.map?.dispose();let r=new t.CanvasTexture(We(n.size,n.half,n.draw(e.dark)));r.colorSpace=t.SRGBColorSpace,r.anisotropy=8,n.m.map=r,n.m.needsUpdate=!0}k.material.color.set(e.dark?14674154:5333612);for(let t of w)t.material.color.set(e.dark?11451072:16777215);e.touch()};return window.addEventListener(`themechange`,M),M(),{dispose:()=>window.removeEventListener(`themechange`,M),update(t,n,a){e.renderer.getDrawingBufferSize(i.size.value),i.far.value=Math.min(Ue,Math.max(120,85+r.position.y*9));for(let t of w){let n=t.position.distanceTo(r.position);t.material.opacity=(e.dark?.5:.85)*Math.min(1,Math.max(0,(n-14)/60))}let o=a?0:Math.min(1,Math.max(0,(n-40)/120))*Math.min(1,Math.max(0,(t.y-20)/60));if(k.visible=o>.01,!k.visible)return;k.material.opacity=.2*o;let s=n*Q*.022;for(let e=0;e<90;e++){let[n,r,i,a]=T[e],o=((r-t.y)%60+60)%60-30,c=Math.hypot(n,i)<2.4?3:1;for(let r=0;r<2;r++)O[e*6+r*3]=t.x+n*c,O[e*6+r*3+1]=t.y+o+r*s*a,O[e*6+r*3+2]=t.z+i*c}D.attributes.position.needsUpdate=!0}}}var Xe={eye:[26,14,30],look:[0,3,0],fov:38,span:15,polar:[.04,1.6],key:[-5,8,6]},Ze=[`fall`,`start`,`brake`,`final`,`down`],Qe=2*ue,$e=[`t`,`x`,`y`,`z`,`qx`,`qy`,`qz`,`qw`,`thrust`,`gx`,`gz`,`fx`,`fz`,`twist`,`legs`,`est`,`fall`,`vx`,`vz`,`left`,`aimX`,`aimZ`,`windX`,`windZ`,`tilt`],et=e=>{let t=e.up,n=e.pilot,r=e.airflow;return{t:e.t,x:(e.px-oe.cg*t[0])*Q,y:e.height*Q,z:(e.pz-oe.cg*t[2])*Q,qx:e.qx,qy:e.qy,qz:e.qz,qw:e.qw,thrust:e.thrust/oe.thrust,gx:e.gx,gz:e.gz,fx:e.fx,fz:e.fz,twist:e.twist,legs:e.legs,est:n.height,fall:e.destroyed?0:-e.vy,vx:e.vx,vz:e.vz,left:n.left,aimX:n.aim.x,aimZ:n.aim.z,windX:r[0],windZ:r[1],tilt:e.tilt,alt:e.altimeter,sat:e.satellite,altOk:e.altimeterOk,phase:Ze.indexOf(n.phase),proven:n.proven,down:e.touched,gone:e.destroyed}};function tt(e,t){let{THREE:n,scene:r,camera:i,controls:a}=e,o=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;i.near=2,i.far=1700,i.updateProjectionMatrix();let s=Ye(e),c=Re({shell:15265263,cap:13149803,dark:3884366,legs:0}),l=c.userData,u=Ve(),d=new n.Vector3,f=new n.Vector3;r.add(c),u.flame.position.y=l.exit,l.swivel.add(u.flame),r.add(u.splash);let p=new n.PointLight(16755548,0,60,1.6);r.add(p);let m=document.createElement(`canvas`);m.width=m.height=128;let h=m.getContext(`2d`),g=h.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,`rgba(255,196,120,1)`),g.addColorStop(.25,`rgba(255,150,70,.42)`),g.addColorStop(1,`rgba(255,120,40,0)`),h.fillStyle=g,h.fillRect(0,0,128,128);let _=new n.Sprite(new n.SpriteMaterial({map:new n.CanvasTexture(m),transparent:!0,depthWrite:!1,blending:n.AdditiveBlending}));_.renderOrder=4,r.add(_);let v=document.createElement(`canvas`);v.width=v.height=256;let y=v.getContext(`2d`);for(let e=0;e<90;e++){let t=e*2.4,n=74*Math.sqrt(e/90)*(.7+.5*Math.abs(Math.sin(e*7.7))),r=128+n*Math.cos(t),i=128+n*Math.sin(t),a=18+26*Math.abs(Math.sin(e*3.1)),o=y.createRadialGradient(r,i,0,r,i,a);o.addColorStop(0,`rgba(6,6,7,.34)`),o.addColorStop(1,`rgba(6,6,7,0)`),y.fillStyle=o,y.fillRect(0,0,256,256)}let b=new n.Mesh(new n.PlaneGeometry(11,11),new n.MeshBasicMaterial({map:new n.CanvasTexture(v),transparent:!0,depthWrite:!1}));b.rotation.x=-Math.PI/2,b.renderOrder=-6,b.visible=!1,r.add(b);let x=new we,S=new Float32Array(120),C=new Te(x,new fe({color:5226928,linewidth:1.7,transparent:!0,opacity:.9,depthWrite:!1})),w=new n.Mesh(new n.RingGeometry(.86,1,72),new n.MeshBasicMaterial({color:5226928,transparent:!0,depthWrite:!1,side:n.DoubleSide}));x.setPositions(S),C.frustumCulled=!1,C.renderOrder=4,w.rotation.x=-Math.PI/2,w.renderOrder=-5,r.add(C,w);let T=new n.BufferGeometry,E=new Float32Array(1560),D=new Float32Array(2080),O=new n.Points(T,new n.ShaderMaterial({transparent:!0,depthWrite:!1,uniforms:{px:{value:1},tint:{value:new n.Color},res:{value:new n.Vector2(1,1)}},vertexShader:`attribute vec4 look;varying vec4 vL;uniform float px;void main(){vL=look;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(900.,look.x*px/-m.z);}`,fragmentShader:`varying vec4 vL;uniform vec3 tint;uniform vec2 res;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),k=.6*n(p*2.4+vL.w*40.)+.4*n(p*5.+vL.w*90.),a=(1.-smoothstep(.15,1.,r+.55*(k-.42)))*vL.y;vec2 e=abs(gl_FragCoord.xy/res*2.-1.);e*=e*e;a*=1.-smoothstep(.34,1.02,e.x+e.y);if(a<.004)discard;
      float g=clamp(vL.z*(.55+.9*k),0.,1.6);vec3 c=mix(tint*(.72+.5*k),mix(vec3(.93,.34,.07),vec3(1.,.85,.52),clamp(g-.45,0.,1.)),clamp(g,0.,1.));gl_FragColor=vec4(c,a);}`}));T.setAttribute(`position`,new n.BufferAttribute(E,3)),T.setAttribute(`look`,new n.BufferAttribute(D,4)),O.frustumCulled=!1,O.renderOrder=7,r.add(O);let k=new se,A=[et(k)],j=`ready`,M=0,N=1,P=6,ee=3,F=1/0,te=!0,ne=()=>{},re=()=>{},I={...A[0]},ie=e=>{let t=Math.min(A.length-1,Math.max(0,e/Qe)),n=A[Math.floor(t)],r=A[Math.min(A.length-1,Math.floor(t)+1)],i=t-Math.floor(t);Object.assign(I,i<.5?n:r);for(let e of $e)I[e]=n[e]+(r[e]-n[e])*i;return I},L=e=>{j=e,te=!0,re(e)},R=(e,t)=>{let n=Math.sin(e*127.1+t*311.7)*43758.5453;return n-Math.floor(n)},ae=2.8,oe=window.innerWidth<720,ce=oe?60:110,le=e=>{let t=Math.floor(Math.min(e,A.at(-1).t)*ce);for(let n=0;n<400;n++){let r=t-n,i=r/ce,a=e-i,o=n*4;if(D[o+1]=0,r<0||a>ae)continue;let s=A[Math.min(A.length-1,Math.round(i/Qe))],c=s.y+.4;if(s.thrust<.1||c>13||s.gone)continue;let l=s.thrust*(1-c/13)**1.5,u=R(r,1)*6.283,d=1.9+(8+20*R(r,2))*l*.62*(1-Math.exp(-a/.62))+.5*a,f=.9+2.3*Math.sqrt(a)*(.6+.8*R(r,3));E[n*3]=s.x+d*Math.cos(u)+s.windX*Q*a*.55,E[n*3+1]=.2+f*.24+(.25+.9*R(r,4))*a*l,E[n*3+2]=s.z+d*Math.sin(u)+s.windZ*Q*a*.55,D[o]=f*2,D[o+1]=Math.min(1,l*1.7)*(oe?.4:.3)*Math.min(1,a/.16)*(1-a/ae)**1.4,D[o+2]=Math.max(0,1-d/3.4)*I.thrust*.9,D[o+3]=R(r,5)}for(let t=400;t<520;t++){let n=t-400,r=t*4,i=e-F-R(n,6)*.45,a=A.at(-1);if(D[r+1]=0,i<0||i>7)continue;let o=R(n,1)*6.283,s=(2+9*R(n,2))*(n%3?1:1.7)*.6*(1-Math.exp(-i/.6)),c=1.1+1.7*Math.sqrt(i)*(.6+.8*R(n,3));E[t*3]=a.x+s*Math.cos(o)+a.windX*Q*i*.6,E[t*3+1]=.3+c*.25+(n%3?1+5.5*R(n,4):.4)*(1-Math.exp(-i/1.4)),E[t*3+2]=a.z+s*Math.sin(o)+a.windZ*Q*i*.6,D[r]=c*2,D[r+1]=.42*Math.min(1,i/.06)*(1-i/7)**1.6,D[r+2]=Math.max(0,1.5-i*(.8+R(n,7))),D[r+3]=R(n,5)}T.attributes.position.needsUpdate=T.attributes.look.needsUpdate=!0},ue=t=>{let n=t.phase<4&&!t.gone;if(C.visible=w.visible=n,!n)return;let r=Math.max(.6,t.left+(t.phase===2?2.8:0)),i=(t.proven?0:t.aimX)*Q,a=(t.proven?0:t.aimZ)*Q,o=t.vx*Q,s=t.vz*Q,c=t.fall*Q,l=(e,t,n)=>[(6*(n-e)-4*t*r)/(r*r),(6*(e-n)+2*t*r)/(r*r)],[u,d]=l(t.x,o,i),[f,p]=l(t.z,s,a),m=t.proven?2*(c*r-t.y)/(r*r):0;for(let e=0;e<40;e++){let n=r*e/39,l=n*n/2,h=n*n*n/(6*r);S[e*3]=t.proven?t.x+o*n+u*l+(d-u)*h:t.x+(i-t.x)*n/r,S[e*3+2]=t.proven?t.z+s*n+f*l+(p-f)*h:t.z+(a-t.z)*n/r,S[e*3+1]=Math.max(.05,t.proven?t.y-c*n+m*l:t.y*(1-e/39))}x.setPositions(S),w.position.set(i,.04,a);let h=t.proven?5226928:13149803;C.material.color.set(e.dark||!t.proven?h:748387),w.material.color.copy(C.material.color);let g=Math.min(1,t.y/10);C.material.opacity=.85*g,w.material.opacity=.95*Math.min(1,t.y/4)},z=new n.Vector3,B=new n.Vector3,de=new n.Vector3,V=new n.Vector3,H=new n.Spherical,pe=new n.Vector3,U={az:0,el:0},W=!1,G=!1,K=(e,t)=>{if(W){pe.copy(i.position).sub(a.target);let e=new n.Spherical().setFromVector3(pe),t=e.theta-H.theta;t-=Math.round(t/6.2832)*6.2832,(Math.abs(t)>1e-4||Math.abs(e.phi-H.phi)>1e-4)&&(U.az+=t,U.el=Math.min(.9,Math.max(-.9,U.el-(e.phi-H.phi))))}let r=Math.max(0,e.y),s=i.aspect,c=1-Math.min(1,r/34),l=c*c*(3-2*c);z.set(e.x,e.y,e.z).addScaledVector(d,6);let u=Math.hypot(e.x,e.z),f=l*Math.min(1,7/Math.max(u,.01)),p=z.x*(1-f),m=z.z*(1-f);B.set(e.x*l*(1-Math.min(1,7/Math.max(u,.01))),0,e.z*l*(1-Math.min(1,7/Math.max(u,.01))));let h=(G?2.5:1.02)-.55*l+U.az,g=(s<1?28:26.5)+12*Math.exp(-(((r-15)/13)**2)),_=.45,v=e=>{let t=g*Math.cos(e),n=g*Math.sin(e),r=Math.hypot(p-B.x,m-B.z);return Math.atan2(z.y+n,Math.max(1,t+r*.2))-e},y=.085,b=1.1;if(v(b)<_)for(let e=0;e<18;e++){let e=(y+b)/2;v(e)>_?y=e:b=e}let x=Math.min(1.45,Math.max(.03,b+U.el)),S=Math.cos(x);i.position.set(p+g*S*Math.cos(h),Math.max(.9,z.y-2.2*l+g*Math.sin(x)),m+g*S*Math.sin(h));let C=Math.atan2(z.y-i.position.y,Math.hypot(z.x-i.position.x,z.z-i.position.z)),w=Math.atan2(-i.position.y,Math.max(1,Math.hypot(B.x-i.position.x,B.z-i.position.z))),T=C-Math.min(.155,Math.max(0,(C-w)*.4));de.set(-Math.cos(h)*Math.cos(T),Math.sin(T),-Math.sin(h)*Math.cos(T)),V.copy(i.position).addScaledVector(de,g);let E=o?0:e.thrust*.035*Math.max(0,1-r/60);E&&(V.x+=E*Math.sin(t*71),V.y+=E*Math.sin(t*83+1));let D=s<1.05?44:40;Math.abs(i.fov-D)>.01&&(i.fov=D,i.updateProjectionMatrix()),a.target.copy(V),i.lookAt(V),H.setFromVector3(pe.copy(i.position).sub(V)),W=!0},me=t=>{let n=ie(t),r=!e.dark;c.position.set(n.x,n.y,n.z),c.quaternion.set(n.qx,n.qy,n.qz,n.qw).normalize(),c.visible=!n.gone,d.set(0,1,0).applyQuaternion(c.quaternion),l.setLegs(n.legs),l.setSwivel(n.gx,n.gz),l.setFins([n.fz+n.twist,n.fz-n.twist,n.fx-n.twist,n.fx+n.twist]);let a=n.y+.44*d.y,m=n.thrust*(1+(o?0:.025*Math.sin(t*57)+.02*Math.sin(t*91)));u.set(m,t,Math.max(.02,a/Math.max(.2,d.y)),r),u.splash.position.set(n.x+d.x*.44-n.gx*a,0,n.z+d.z*.44-n.gz*a),p.position.set(n.x-d.x*1.6,Math.max(.9,a-2.2),n.z-d.z*1.6),p.intensity=m*(r?60:210),_.visible=!r&&n.thrust>.02&&!n.gone,_.position.set(n.x-d.x*.9,n.y-d.y*.9+.44,n.z-d.z*.9),_.scale.setScalar(5+7*m),_.material.opacity=.5*m,b.visible=n.gone,n.gone&&b.position.set(n.x,.02,n.z),ue(n),K(n,t),le(t),e.renderer.getDrawingBufferSize(O.material.uniforms.res.value),O.material.uniforms.px.value=e.canvas.height/2/Math.tan(i.fov*Math.PI/360),O.material.uniforms.tint.value.set(r?13025720:8748919).convertLinearToSRGB(),C.material.resolution.set(e.canvas.clientWidth,e.canvas.clientHeight),s.update(f.copy(z),j===`ready`?0:n.fall,o);let h=k.notes[0];for(let e of k.notes)e.t<=t+.001&&(h=e);ne({t,length:A.at(-1).t,height:n.est,fall:n.fall,tilt:n.tilt,alt:n.alt,sat:n.sat,altOk:n.altOk,phase:Ze[n.phase],down:n.down,note:h})},he=e.dark,q=0;return e.onTick(t=>{if(j===`live`){M+=t*N;let e=0;for(;!k.done&&k.t<M+Qe&&e++<24;)k.step(),k.step(),A.push(et(k)),k.destroyed&&F===1/0&&(F=k.t);k.done&&M>k.t+(F<1/0?7:1.6)&&L(`over`)}else j===`replay`&&(M+=t*N,M>A.at(-1).t+(F<1/0?7:1.6)&&L(`over`));let n=j===`live`||j===`replay`,r=e.canvas.width+e.canvas.height;return(n||te||e.dark!==he||r!==q)&&(te=!1,he=e.dark,q=r,me(M),e.touch()),n}),t({get mode(){return j},get flight(){return k},prepare(e,t){P=e,t&&ee++,k=new se({wind:P,seed:ee}),A=[et(k)],M=0,F=1/0,G=!1,L(`ready`)},start(){G=!1,L(`live`)},replay(){M=0,G=!G,U.az=U.el=0,L(`replay`)},seek(e){M=e,te=!0,j!==`over`&&L(`over`)},slow(e){N=e?.25:1},failAltimeter(e,t){k.failAltimeter(e,t)},failStart(){k.failStart()},onFrame(e){ne=e},onMode(e){re=e}}),()=>s.dispose()}var $=n(),nt=`h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors disabled:opacity-40`,rt=`${nt} text-ink ring-line-strong enabled:hover:ring-teal`,it=e=>`${Math.max(0,Math.round(e)).toLocaleString(`en-US`)} m`,at=[[`jumps`,90],[`freezes`,0],[`jumps`,-120],[`drifts`,14]],ot=e=>100-100*Math.sqrt(Math.min(1,Math.max(0,e/ae))),st={now:`Ready at 3,000 meters`,why:`The stage falls toward the pad at about 750 kilometers per hour. It has one chance to stop.`,tone:`calm`};function ct(){let e=(0,z.useRef)(null),[t,n]=(0,z.useState)(`ready`),[r,i]=(0,z.useState)(st),[a,o]=(0,z.useState)(null),[s,c]=(0,z.useState)(6),[l,u]=(0,z.useState)(!1),[d,f]=(0,z.useState)(!1),[p,m]=(0,z.useState)(0),[h,g]=(0,z.useState)(!1),[_,v]=(0,z.useState)(!1),y=(0,z.useRef)(0),b=(0,z.useRef)(``),x={height:(0,z.useRef)(null),speed:(0,z.useRef)(null),me:(0,z.useRef)(null),alt:(0,z.useRef)(null),sat:(0,z.useRef)(null),altText:(0,z.useRef)(null),satText:(0,z.useRef)(null),time:(0,z.useRef)(null)},S=(0,z.useCallback)(t=>{let n=e.current;if(!n)return;x.height.current&&(x.height.current.textContent=it(t.height)),x.speed.current&&(x.speed.current.textContent=`${Math.max(0,Math.round(t.fall))} m/s`),x.me.current?.style.setProperty(`top`,`${ot(t.height)}%`);let r=n.mode!==`ready`&&!t.down,a=Number.isFinite(t.alt)?t.alt:t.height,s=Number.isFinite(t.sat)?t.sat:t.height;for(let[e,n,i,o]of[[x.alt.current,a,x.altText.current,`Altimeter`],[x.sat.current,s,x.satText.current,`Satellite`]])if(e&&i){e.style.top=`${ot(n)}%`,e.style.opacity=r?`1`:`0`;let a=o===`Altimeter`&&!t.altOk?`Altimeter, ignored`:o;i.textContent!==a&&(i.textContent=a)}x.alt.current&&(x.alt.current.dataset.bad=String(!t.altOk)),x.time.current&&n.mode!==`live`&&(x.time.current.max=String(t.length),(document.activeElement!==x.time.current||n.mode===`replay`)&&(x.time.current.value=String(t.t)),x.time.current.style.setProperty(`--fill`,`${100*Math.min(1,t.t/t.length)}%`)),n.mode!==`ready`&&(t.note.now+t.note.why!==b.current&&(b.current=t.note.now+t.note.why,i(t.note),n.flight.decided&&t.note===n.flight.notes.at(-1)&&o(n.flight.result)),n.mode===`live`&&t.phase!==`fall`&&t.phase!==`start`&&v(!0))},[]),C=(0,z.useCallback)(t=>{e.current=t,t.onFrame(S),t.onMode(n),t.prepare(6)},[S]),w=(t,n=!1)=>{e.current?.prepare(t,n),b.current=``,i(st),o(null),f(!1),m(0),v(!1),g(!1)};return{ready:C,els:x,mode:t,text:r,result:a,wind:s,slow:l,broken:d,starts:p,lit:_,refused:h,go:(t=!1)=>{let n=e.current;n?n.mode===`live`?w(s):(n.mode!==`ready`&&w(s,!0),!ce(s)&&!t?g(!0):(g(!1),n.start())):i({now:`This browser cannot show the simulation`,why:`It needs WebGL 2 for the 3D view. The results below were measured without it.`,tone:`warn`})},turnWind:e=>{c(e),t!==`live`&&w(e)},toggleSlow:()=>{e.current?.slow(!l),u(!l)},altimeter:()=>{let[t,n]=at[y.current++%at.length];e.current?.failAltimeter(t,n),f(!0)},engine:()=>{e.current?.failStart(),m(p+1)},replay:()=>{b.current=``,e.current?.replay()},seek:t=>e.current?.seek(t)}}function lt({l:e}){return(0,$.jsxs)(`div`,{className:`pointer-events-none absolute bottom-[13%] right-[74px] top-[9%] w-px bg-line-strong sm:right-[92px]`,"aria-hidden":`true`,children:[[3e3,1e3,300,50].map(e=>(0,$.jsxs)(`span`,{className:`num absolute right-3 -translate-y-1/2 whitespace-nowrap text-[11.5px] text-faint`,style:{top:`${ot(e)}%`},children:[e.toLocaleString(`en-US`),` m`]},e)),(0,$.jsx)(`span`,{className:`absolute left-1/2 top-full h-px w-7 -translate-x-1/2 bg-sand`}),(0,$.jsx)(`span`,{className:`absolute right-6 top-full -translate-y-1/2 text-[11.5px] text-sand-ink`,children:`Pad`}),(0,$.jsx)(`div`,{ref:e.els.sat,className:`absolute left-0 h-px w-3 bg-ink opacity-0 transition-opacity`,children:(0,$.jsx)(`span`,{ref:e.els.satText,className:`absolute left-4 top-0 translate-y-[3px] whitespace-nowrap text-[11.5px] leading-none text-muted`,children:`Satellite`})}),(0,$.jsx)(`div`,{ref:e.els.alt,"data-bad":`false`,className:`group absolute left-0 h-px w-3 bg-ink opacity-0 transition-opacity data-[bad=true]:h-0.5 data-[bad=true]:bg-sand`,children:(0,$.jsx)(`span`,{ref:e.els.altText,className:`absolute bottom-0 left-4 mb-[2px] w-[62px] text-[11.5px] leading-[1.1] text-muted group-data-[bad=true]:text-sand-ink`,children:`Altimeter`})}),(0,$.jsx)(`div`,{ref:e.els.me,className:`absolute left-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal ring-4 ring-page`,style:{top:0}})]})}function ut({r:e}){let t=[[`Speed downward`,le.down,e?.down,`m/s`],[`Speed sideways`,le.side,e?.side,`m/s`],[`Lean`,le.tilt,e?.tilt,`°`],[`Distance from the center`,le.off,e?.off,`m`]];return(0,$.jsxs)(`div`,{"aria-live":`polite`,children:[(0,$.jsx)(`p`,{className:`mt-7 text-[14.5px] font-medium ${e?e.landed?`text-teal`:`text-sand-ink`:`text-ink`}`,children:e?e.landed?`Landed inside every limit`:`This landing does not count`:`A landing counts only inside these limits`}),(0,$.jsx)(`ul`,{className:`mt-3 border-b border-line`,children:t.map(([e,t,n,r])=>{let i=r===`°`?`°`:` ${r}`;return(0,$.jsxs)(`li`,{className:`flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]`,children:[(0,$.jsx)(`span`,{className:`text-ink`,children:e}),(0,$.jsxs)(`span`,{className:`num text-right text-muted`,children:[n!==void 0&&(0,$.jsxs)(`span`,{className:`mr-2 font-medium ${n!==void 0&&n>t?`text-neg`:`text-teal`}`,children:[n<20?n.toFixed(1):Math.round(n),i]}),n===void 0?`at most ${t}${i}`:`of ${t}${i}`]})]},e)})})]})}function dt({l:e}){let t=e.mode===`live`;return(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`button`,{type:`button`,onClick:()=>e.go(),className:`h-12 w-full rounded-xl px-6 text-[15px] font-medium transition-colors ${t?`text-ink ring-1 ring-inset ring-line-strong hover:ring-teal`:`bg-btn text-btn-ink`}`,children:t?`Back to the start`:e.mode===`ready`?`Start the landing`:`Fly again`}),e.refused&&(0,$.jsx)(`button`,{type:`button`,onClick:()=>e.go(!0),className:`mt-3 text-left text-[14px] text-sand-ink underline decoration-line-strong underline-offset-4 hover:decoration-sand`,children:`Switch this check off and try anyway`})]})}function ft(){let e=ct(),t=e.mode===`live`,n=e.mode===`over`||e.mode===`replay`,r=!ce(e.wind),i=e.refused?{now:`It refuses to start`,why:`The wind is ${e.wind} m/s and its limit is 10 m/s. Above that it would miss the pad too often.`,tone:`warn`}:e.text,a=i.tone===`good`?`text-teal`:i.tone===`warn`?`text-sand-ink`:i.tone===`bad`?`text-neg`:`text-ink`;return(0,$.jsxs)(`div`,{className:`grid items-start gap-10 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:gap-12`,children:[(0,$.jsxs)(`div`,{className:`min-w-0`,children:[(0,$.jsxs)(ne,{options:Xe,setup:t=>tt(t,e.ready),label:`A rocket stage falls toward a round landing pad and lands on four legs`,className:`-mx-[18px] h-[440px] sm:mx-0 sm:h-[600px]`,edge:!1,children:[(0,$.jsx)(lt,{l:e}),(0,$.jsxs)(`dl`,{className:`num pointer-events-none absolute left-[18px] top-[5%] space-y-3 text-ink sm:left-2`,children:[(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`dt`,{className:`text-[12.5px] text-muted`,children:`Height`}),(0,$.jsx)(`dd`,{className:`text-[22px] font-medium tracking-[-.02em] sm:text-[26px]`,children:(0,$.jsx)(`span`,{ref:e.els.height,children:`3,000 m`})})]}),(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`dt`,{className:`text-[12.5px] text-muted`,children:`Falling at`}),(0,$.jsx)(`dd`,{className:`text-[22px] font-medium tracking-[-.02em] sm:text-[26px]`,children:(0,$.jsx)(`span`,{ref:e.els.speed,children:`205 m/s`})})]})]})]}),(0,$.jsxs)(`div`,{className:`mt-4 min-h-[8.1em] sm:min-h-[5.4em]`,"aria-live":`polite`,children:[(0,$.jsx)(`p`,{className:`text-[20px] font-medium leading-snug tracking-[-.015em] sm:text-[22px] ${a}`,children:i.now}),(0,$.jsx)(`p`,{className:`mt-1.5 max-w-[60ch] text-[15px] leading-relaxed text-muted`,children:i.why})]}),(0,$.jsx)(`div`,{className:`mb-4 lg:hidden`,children:(0,$.jsx)(dt,{l:e})}),(0,$.jsxs)(`div`,{className:`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2`,children:[(0,$.jsx)(`button`,{type:`button`,"aria-pressed":e.slow,onClick:e.toggleSlow,className:`${nt} ${e.slow?`text-teal ring-teal`:`text-ink ring-line-strong hover:ring-teal`}`,children:`Slow motion`}),(0,$.jsx)(`button`,{type:`button`,disabled:!n,onClick:e.replay,className:rt,children:`Replay from the other side`}),(0,$.jsx)(`input`,{ref:e.els.time,type:`range`,min:0,max:30,step:.02,defaultValue:0,disabled:!n,"aria-label":`Moment of the flight`,onChange:t=>e.seek(Number(t.target.value)),className:`frontier-range min-w-[140px] flex-1 ${n?``:`invisible max-sm:hidden`}`})]})]}),(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`div`,{className:`mb-7 hidden lg:block`,children:(0,$.jsx)(dt,{l:e})}),(0,$.jsxs)(`label`,{className:`block text-[14px]`,children:[(0,$.jsxs)(`span`,{className:`flex justify-between gap-4`,children:[(0,$.jsx)(`span`,{className:`font-medium text-ink`,children:`Wind at the pad`}),(0,$.jsxs)(`span`,{className:`num ${r?`text-sand-ink`:`text-muted`}`,children:[e.wind,` m/s`,r?`, above its limit`:``]})]}),(0,$.jsx)(`input`,{type:`range`,min:0,max:24,step:1,value:e.wind,disabled:t,onChange:t=>e.turnWind(Number(t.target.value)),className:`frontier-range mt-3 w-full disabled:opacity-45`,style:{"--fill":`${100*e.wind/24}%`}}),(0,$.jsxs)(`span`,{className:`relative mt-1 block h-5 text-[12.5px] text-faint`,children:[(0,$.jsx)(`span`,{className:`absolute left-0`,children:`Calm`}),(0,$.jsx)(`span`,{className:`absolute -translate-x-1/2 text-sand-ink`,style:{left:`${1e3/24}%`},children:`Limit`}),(0,$.jsx)(`span`,{className:`absolute right-0`,children:`Storm`})]})]}),(0,$.jsx)(`p`,{className:`mt-6 text-[14px] font-medium text-ink`,children:`Break something in flight`}),(0,$.jsxs)(`div`,{className:`mt-3 flex flex-wrap gap-2`,children:[(0,$.jsx)(`button`,{type:`button`,disabled:!t||e.broken||!!e.result,onClick:e.altimeter,className:rt,children:`Fail the altimeter`}),(0,$.jsx)(`button`,{type:`button`,disabled:n||e.lit||e.starts>1,onClick:e.engine,className:rt,children:e.starts===0?`Fail the first engine start`:e.starts===1?`Fail the second start too`:`The engine will not start`})]}),(0,$.jsx)(ut,{r:e.result})]})]})}export{ft as default};