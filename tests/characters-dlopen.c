#include <assert.h>
#include <complex.h>
#include <dlfcn.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "../code/characters.h"

/* Linux x86_64 shared-object acceptance, not Android ABI acceptance.
   POSIX dlsym returns void*; memcpy avoids a non-ISO function-pointer cast.
   Function/data pointer sizes are checked for this particular host. */
typedef unsigned (*count_function)(unsigned);
typedef int (*generate_function)(unsigned,unsigned,struct dirichlet_character *);
typedef int (*verify_function)(const struct dirichlet_character *);
typedef double complex (*value_function)(const struct dirichlet_character *,unsigned);
typedef double complex (*evaluate_function)(
    const struct dirichlet_character *, unsigned, double complex);

static void check_coordinates(const char *operation, double x, double y,
                              double real, double imaginary) {
    if (!(fabs(x-real)<1e-13 && fabs(y-imaginary)<1e-13)) {
        fprintf(stderr,"%s returned (%.17g, %.17g), expected (%.17g, %.17g)\n",
                operation,x,y,real,imaginary);
        abort();
    }
}
/* Observe each return once, at the actual caller. Passing it through a
   second complex-valued argument exposed the physical polar slots under
   one ICK host profile. Only scalar coordinates enter the comparison. */
#define assert_coordinates(expr,x,y) do { \
    volatile double complex observed=(expr); \
    check_coordinates(#expr,creal(observed),cimag(observed),(x),(y)); \
} while (0)
#define assert_invalid(expr) do { \
    volatile double complex rejected=(expr); \
    assert(isnan(creal(rejected)) && isnan(cimag(rejected))); \
} while (0)

int main(int argc, char **argv) {
    assert(argc==2);
    void *handle=dlopen(argv[1],RTLD_NOW|RTLD_LOCAL);
    if (handle==NULL) {
        fprintf(stderr,"dlopen: %s\n",dlerror());
        return 1;
    }
    count_function count=NULL;
    generate_function generate=NULL;
    verify_function verify=NULL;
    value_function value=NULL;
    evaluate_function partial_sum=NULL, local_factor=NULL, finite_product=NULL;
    _Static_assert(sizeof count==sizeof(void *),"dlsym pointer representation");
    _Static_assert(sizeof generate==sizeof(void *),"dlsym pointer representation");
    _Static_assert(sizeof verify==sizeof(void *),"dlsym pointer representation");
    _Static_assert(sizeof value==sizeof(void *),"dlsym pointer representation");
    _Static_assert(sizeof partial_sum==sizeof(void *),"dlsym pointer representation");
    void *symbol=dlsym(handle,"dirichlet_characters_count");
    assert(symbol!=NULL); memcpy(&count,&symbol,sizeof count);
    symbol=dlsym(handle,"dirichlet_characters_generate");
    assert(symbol!=NULL); memcpy(&generate,&symbol,sizeof generate);
    symbol=dlsym(handle,"dirichlet_characters_verify");
    assert(symbol!=NULL); memcpy(&verify,&symbol,sizeof verify);
    symbol=dlsym(handle,"dirichlet_characters_value");
    assert(symbol!=NULL); memcpy(&value,&symbol,sizeof value);
    symbol=dlsym(handle,"dirichlet_characters_partial_sum");
    assert(symbol!=NULL); memcpy(&partial_sum,&symbol,sizeof partial_sum);
    symbol=dlsym(handle,"dirichlet_characters_local_factor");
    assert(symbol!=NULL); memcpy(&local_factor,&symbol,sizeof local_factor);
    symbol=dlsym(handle,"dirichlet_characters_finite_product");
    assert(symbol!=NULL); memcpy(&finite_product,&symbol,sizeof finite_product);
    assert(count(5)==4u && count(8)==4u && count(128)==64u);
    struct dirichlet_character chi;
    assert(generate(5,1,&chi));
    assert(verify(&chi));
    assert(chi.conductor==5u && chi.value_order==4u && chi.parity==1u);
    assert_coordinates(value(&chi,2u),0.0,1.0);
    assert_coordinates(partial_sum(&chi,2u,2.0),1.0,0.25);
    assert_coordinates(local_factor(&chi,2u,2.0),16.0/17.0,4.0/17.0);
    /* Factors at 2 and 3 for chi(2)=i and chi(3)=-i. */
    assert_coordinates(finite_product(&chi,3u,2.0),666.0/697.0,90.0/697.0);
    /* At this non-real argument, chi(2) times 2^(-s) equals 1/4. */
    /* Construct the caller's input at runtime just as in the grid consumer.
       Verify both coordinates before testing the shared library. */
    volatile double real_part=2.0, imaginary_part=acos(-1.0)/(2.0*log(2.0));
    double complex s=CMPLX(real_part,imaginary_part);
    assert_coordinates(s,2.0,2.2661800709135969);
    assert_coordinates(partial_sum(&chi,2u,s),1.25,0.0);
    assert_coordinates(local_factor(&chi,2u,s),4.0/3.0,0.0);
    assert_coordinates(finite_product(&chi,2u,s),4.0/3.0,0.0);
    assert_invalid(partial_sum(&chi,128u,s));
    assert_invalid(local_factor(&chi,4u,s));
    assert_invalid(finite_product(&chi,32u,s));
    chi.conductor=1;
    assert(!verify(&chi));
    assert(!isfinite(creal(value(&chi,2u))));
    chi.conductor=5;
    chi.index=3;
    assert(!verify(&chi));
    assert(!isfinite(creal(value(&chi,2u))));
    assert_invalid(partial_sum(&chi,2u,s));
    assert_invalid(local_factor(&chi,2u,s));
    assert_invalid(finite_product(&chi,2u,s));
    assert(generate(5,3,&chi));
    assert(verify(&chi));
    assert_coordinates(value(&chi,2u),0.0,-1.0);
    assert_coordinates(local_factor(&chi,2u,2.0),16.0/17.0,-4.0/17.0);
    /* chi(2) is exactly zero. Evaluating 2^1100 first loses that fact. */
    assert(generate(2,0,&chi));
    assert_coordinates(partial_sum(&chi,2u,-1100.0),1.0,0.0);
    assert_coordinates(local_factor(&chi,2u,-1100.0),1.0,0.0);
    assert_coordinates(finite_product(&chi,2u,-1100.0),1.0,0.0);
    assert(generate(8,2,&chi));
    assert(chi.conductor==8u && chi.parity==0u);
    assert_coordinates(value(&chi,7u),1.0,0.0);
    assert(generate(1,0,&chi));
    assert_coordinates(value(&chi,0u),1.0,0.0);
    assert_coordinates(partial_sum(&chi,3u,2.0),49.0/36.0,0.0);
    assert(dlclose(handle)==0);
    puts("Standalone C11 shared-library dlopen C ABI checks passed");
    return 0;
}
